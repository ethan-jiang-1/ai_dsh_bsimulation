#!/usr/bin/env node
/**
 * The kill-rate baseline: inject one canonical defect at a time and run the
 * narrowest suite that should notice it. A survivor is a hole in the assets,
 * not a product statement — it says "this suite did not distinguish".
 *
 *   tsx checks/mutants/run.ts            # run all, exit 1 on a survivor
 *   tsx checks/mutants/run.ts --list
 *   tsx checks/mutants/run.ts --only M2
 *   tsx checks/mutants/run.ts --files <p1,p2,...>
 *   tsx checks/mutants/run.ts --changed-since <ref>
 *   tsx checks/mutants/run.ts --record-baseline   # refresh checks/mutants/baseline.json
 */
import fs from 'node:fs'
import { availableParallelism } from 'node:os'
import path from 'node:path'
import { spawn, spawnSync, type ChildProcess, type SpawnSyncReturns } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { assignLane, isSuiteFile, isVitestSuite, isWholeClientSuite, vitestProjectOf, type VitestProject } from '../test/lanes.ts'
import { errorMessage, formatScalar } from '../gates/lib.ts'
import { packIdentity } from '../../packages/bizsim-pack/src/lib/pack-id.ts'
import { acquireMutantLock, mutantLockMessage, readMutantLock, releaseMutantLock } from './lock.ts'
import { assertSupportedNode } from '../../tools/dev/require-node.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const REPORT = path.join(ROOT, 'runtime/reports/mutants.json')
const BASELINE = path.join(ROOT, 'checks/mutants/baseline.json')

export interface MutantSpec {
  id: string
  name: string
  file: string
  from: string
  to: string
  alsoFrom?: string
  alsoTo?: string
  suite: string
}

export interface MutantBaselineShape {
  format?: unknown
  at?: unknown
  commit?: unknown
  packDigest?: unknown
  durationMs?: unknown
  total?: unknown
  killed?: unknown
  survivors?: unknown
}

export function baselineProblems({
  baseline,
  mutants,
  packDigest,
  checksChangedFiles = [],
  otherChecksChangedFiles = [],
}: {
  baseline?: unknown
  mutants?: unknown
  packDigest?: string | null
  checksChangedFiles?: readonly string[]
  otherChecksChangedFiles?: readonly string[]
} = {}): { errors: string[]; warnings: string[] } {
  const errors: string[] = []
  const warnings: string[] = []
  if (!baseline || typeof baseline !== 'object') {
    return { errors: ['missing checks/mutants/baseline.json; run pnpm test:mutants --record-baseline'], warnings }
  }
  const b = baseline as MutantBaselineShape
  if (b.format !== 1) errors.push(`baseline format is ${formatScalar(b.format, 'missing')}, expected 1`)
  const commit = typeof b.commit === 'string' ? b.commit : ''
  if (!/^[0-9a-f]{40}$/.test(commit)) errors.push('baseline does not name its run commit')
  const baselineDigest = typeof b.packDigest === 'string' ? b.packDigest : ''
  if (!/^[0-9a-f]{64}$/.test(baselineDigest)) errors.push('baseline does not name the pack digest it measured')
  if (!Array.isArray(mutants)) return { errors, warnings }
  const total = typeof b.total === 'number' ? b.total : Number(b.total)
  const killed = typeof b.killed === 'number' ? b.killed : Number(b.killed)
  if (b.total !== mutants.length) {
    errors.push(
      `baseline records ${formatScalar(b.total, 'missing')} mutants, run.ts defines ${mutants.length}; run pnpm test:mutants --record-baseline`,
    )
  }
  if (b.killed !== b.total) {
    const surviving = Number.isFinite(total) && Number.isFinite(killed) ? total - killed : 'unknown'
    errors.push(`baseline records ${String(surviving)} surviving mutant(s); a recorded baseline is all-killed`)
  }
  if (Array.isArray(b.survivors) && Number.isFinite(total) && Number.isFinite(killed) && b.survivors.length !== total - killed) {
    errors.push('baseline survivors[] does not match killed/total')
  }
  if (packDigest && baselineDigest && packDigest !== baselineDigest) {
    warnings.push(`the pack changed since the mutation baseline (${commit.slice(0, 8)}); re-run pnpm test:mutants --record-baseline when the affected suites move`)
  }
  if (checksChangedFiles.length > 0 && commit) {
    const sample = checksChangedFiles.slice(0, 5).join(', ')
    const extra = checksChangedFiles.length > 5 ? ` (+${checksChangedFiles.length - 5} more)` : ''
    warnings.push(
      `mutant-targeted checks/ or probes/eval/ changed since the mutation baseline (${commit.slice(0, 8)}): ${sample}${extra}; `
      + `re-run pnpm test:mutants --changed-since ${commit.slice(0, 8)} (or --record-baseline at release)`,
    )
  } else if (otherChecksChangedFiles.length > 0 && commit) {
    const sample = otherChecksChangedFiles.slice(0, 5).join(', ')
    const extra = otherChecksChangedFiles.length > 5 ? ` (+${otherChecksChangedFiles.length - 5} more)` : ''
    warnings.push(
      `checks/ or probes/eval/ changed since the mutation baseline (${commit.slice(0, 8)}): ${sample}${extra}; `
      + 'no curated mutant directly targets those file(s) (add a mutant in checks/mutants/run.ts or re-run pnpm test:mutants --record-baseline at release)',
    )
  }
  return { errors, warnings }
}

/** One defect per grammar/identity rule the 2026-11-14 audit found. */
export const MUTANTS: MutantSpec[] = [
  {
    id: 'M1',
    name: 'fence-blind heading',
    file: 'packages/bizsim-pack/src/lib/document.ts',
    from: `  for (let index = 0; index < lines.length; index += 1) {
    if (flags[index]) continue
    const match = (visible[index] ?? '').match(HEADING)`,
    to: `  for (let index = 0; index < lines.length; index += 1) {
    const match = (visible[index] ?? '').match(HEADING)`,
    suite: 'tests/lib/gates/artifact-gates.spec.ts',
  },
  {
    id: 'M2',
    name: 'fence-blind table',
    file: 'packages/bizsim-pack/src/lib/document.ts',
    from: '    if (flags[index] || !isTableLine(visible[index] ?? \'\')) continue',
    to: '    if (!isTableLine(visible[index] ?? \'\')) continue',
    alsoFrom: '    while (index < lines.length && !flags[index] && isTableLine(visible[index] ?? \'\')) {',
    alsoTo: '    while (index < lines.length && isTableLine(visible[index] ?? \'\')) {',
    suite: 'tests/lib/gates/grammar-corpus.spec.ts',
  },
  {
    id: 'M3',
    name: 'case-sensitive header key',
    file: 'packages/bizsim-pack/src/lib/document.ts',
    from: '    const key = (match[1] ?? \'\').toLowerCase()',
    to: '    const key = match[1] ?? \'\'',
    suite: 'tests/lib/gates/artifact-gates.spec.ts',
  },
  {
    id: 'M4',
    name: 'header reads past a section',
    file: 'packages/bizsim-pack/src/lib/document.ts',
    from: '  for (let index = 0; index < firstSectionStart; index += 1) {',
    to: '  for (let index = 0; index < lines.length; index += 1) {',
    suite: 'tests/lib/gates/artifact-gates.spec.ts',
  },
  {
    id: 'M5',
    name: 'duplicate heading accepted',
    file: 'packages/bizsim-pack/src/lib/document.ts',
    from: '  if (section.ambiguous) {',
    to: '  if (false) {',
    suite: 'tests/lib/gates/grammar-corpus.spec.ts',
  },
  {
    id: 'M6',
    name: 'table width unchecked',
    file: 'packages/bizsim-pack/src/lib/document.ts',
    from: '      if (rowCells.length !== width) {',
    to: '      if (false) {',
    suite: 'tests/lib/gates/grammar-corpus.spec.ts',
  },
  {
    id: 'M7',
    name: 'second table accepted',
    file: 'packages/bizsim-pack/src/lib/document.ts',
    from: '      if (section.tables.length > 0) {',
    to: '      if (false) {',
    suite: 'tests/lib/gates/grammar-corpus.spec.ts',
  },
  {
    id: 'M8',
    name: 'run-set root as case target',
    file: 'packages/bizsim-pack/src/lib/paths.ts',
    from: '  if (path.basename(target) === \'runs\') {',
    to: '  if (false) {',
    suite: 'tests/cli/export.e2e.ts',
  },
  {
    id: 'M9',
    name: 'sibling-prefix containment',
    file: 'packages/bizsim-pack/src/lib/paths.ts',
    from: `  const rel = path.relative(canonicalPath(parent), canonicalPath(child))
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))`,
    to: '  return String(canonicalPath(child)).startsWith(String(canonicalPath(parent)))',
    suite: 'tests/cli/workspace-resolve.spec.ts',
  },
  {
    id: 'M10',
    name: 'non-transactional document write',
    file: 'packages/bizsim-pack/src/lib/write.ts',
    from: '      fs.writeFileSync(plan.tmp, plan.text, { encoding: \'utf8\', mode: 0o600 })',
    to: '      fs.writeFileSync(plan.file, plan.text, { encoding: \'utf8\', mode: 0o600 })',
    suite: 'tests/cli/commands.spec.ts',
  },
  {
    id: 'M11',
    name: 'panel fence-blind report',
    file: 'packages/bizsim-pack/src/lib/gates/panel.ts',
    from: '  const body = sectionBody(text, label)',
    to: '  const body = text.split(\'\\n\').find(line => line.trim().startsWith(\'##\') && line.includes(label)) ?? null',
    suite: 'tests/lib/gates/grammar-corpus.spec.ts',
  },
  {
    id: 'M12',
    name: 'cross-workspace receipt accepted',
    file: 'packages/bizsim-pack/src/lib/present-receipt.ts',
    from: '  for (const row of rows.reverse()) {',
    to: '  for (const row of []) {',
    suite: 'tests/lib/gates/grammar-corpus.spec.ts',
  },
  {
    id: 'M13',
    name: 'symlink segment unchecked',
    file: 'packages/bizsim-pack/src/lib/paths.ts',
    from: '    let stat: fs.Stats | null = null\n    try {\n      stat = fs.lstatSync(cursor)\n    } catch {\n      stat = null\n    }',
    to: '    let stat: fs.Stats | null = null',
    suite: 'tests/lib/gates/grammar-corpus.spec.ts',
  },
  {
    id: 'M14',
    name: 'transaction rollback skipped',
    file: 'packages/bizsim-pack/src/lib/write.ts',
    from: '    for (const plan of renamed) {',
    to: '    for (const plan of []) {',
    suite: 'tests/lib/gates/grammar-corpus.spec.ts',
  },
  {
    id: 'M15',
    name: 'valueless flag coerced to boolean',
    file: 'packages/bizsim-pack/scripts/bsim/args.ts',
    from: '    if (next === undefined || next.trim() === \'\' || (looksLikeFlag && !literalValue)) {\n      throw missingValueError(key, spec)\n    }',
    to: '    if (next === undefined || next.trim() === \'\' || (looksLikeFlag && !literalValue)) {\n      flags[key] = true\n      continue\n    }',
    alsoFrom: '    if (typeof value === \'boolean\') throw missingValueError(key, spec)',
    alsoTo: '    if (typeof value === \'boolean\') continue',
    suite: 'tests/cli/command-matrix.spec.ts',
  },
  {
    id: 'M16',
    name: 'shippedFiles ./ prefix dropped',
    file: 'packages/bizsim-pack/src/lib/pack-id.ts',
    from: '    const pattern = String(entry).replace(/^\\.\\//, \'\')',
    to: '    const pattern = String(entry)',
    suite: 'tests/lib/case/pack-id.spec.ts',
  },
  {
    id: 'M17',
    name: 'inline code does not hide comment markers',
    file: 'packages/bizsim-pack/src/lib/document.ts',
    from: '      if (tick >= 0 && (start < 0 || tick < start)) {',
    to: '      if (false) {',
    suite: 'tests/lib/gates/grammar-combinatorial.spec.ts',
  },
  {
    id: 'M18',
    name: 'finalRoute containment removed',
    file: 'packages/bizsim-pack/src/cockpit/routes.ts',
    from: '    file = finalFile(run)',
    to: '    file = { path: path.join(run, \'deliverables/FINAL.md\'), exists: true, isFile: true }',
    suite: 'tests/lib/cockpit/cockpit.e2e.ts',
  },
  {
    id: 'M19',
    name: 'cockpit verdict truncated to human',
    file: 'packages/bizsim-pack/src/cockpit/process.ts',
    from: '      verdict = validationVerdict(text)',
    to: '      verdict = (String(text).match(/validation_verdict:\\s*([a-z]+)/i) || [])[1] || null',
    suite: 'tests/lib/cockpit/cockpit-process.spec.ts',
  },
  {
    id: 'M20',
    name: 'useProcess sequence guard removed',
    file: 'packages/bizsim-pack/src/client/contract/store.ts',
    from: '          if (!alive || !isCurrent(seq, storeGeneration, token)) return\n          setView({ loading: false, data, error: null })',
    to: '          if (!alive) return\n          setView({ loading: false, data, error: null })',
    suite: 'tests/contracts/cockpit-async-interleaving.spec.ts',
  },
  {
    id: 'M21',
    name: 'case-domain raw fs default-deny disabled',
    file: 'checks/gates/document-only.ts',
    from: '    if (isCaseDomainFile(rel)) checkRawCaseFs(sourceFile, rel, raw, bindings)',
    to: '    if (false && isCaseDomainFile(rel)) checkRawCaseFs(sourceFile, rel, raw, bindings)',
    suite: 'tests/checks/gates/document-only.test.ts',
  },
  {
    id: 'M22',
    name: 'appendContained O_NOFOLLOW dropped',
    file: 'packages/bizsim-pack/src/lib/write.ts',
    from: '  const flags = O_WRONLY | O_APPEND | O_CREAT | (O_NOFOLLOW ?? 0)',
    to: '  const flags = O_WRONLY | O_APPEND | O_CREAT',
    suite: 'tests/lib/gates/artifact-gates.spec.ts',
  },
  {
    id: 'M23',
    name: 'rerun history symlink guard dropped',
    file: 'packages/bizsim-pack/src/lib/write.ts',
    from: '  const history = assertRealPath(runDir, historyRel, { label: \'rerun history\' }).target',
    to: '  const history = path.join(runDir, historyRel)',
    suite: 'tests/lib/run/failure-rerun.e2e.ts',
  },
  {
    id: 'M24',
    name: 'withCaseMove target real-path check dropped',
    file: 'packages/bizsim-pack/src/lib/case-ops.ts',
    from: '    assertRealPath(targetAnchor ?? path.dirname(resolvedTarget), resolvedTarget, { label: targetLabel })',
    to: '    /* mutant: skip assertRealPath */',
    suite: 'tests/cli/adopt.e2e.ts',
  },
  {
    id: 'M25',
    name: 'withExternalCaseOutput parent symlink check dropped',
    file: 'packages/bizsim-pack/src/lib/case-ops.ts',
    from: '  assertNoOutputParentSymlinks(target, label)',
    to: '  /* mutant: skip parent symlink guard */',
    suite: 'tests/cli/export.e2e.ts',
  },
  {
    id: 'M26',
    name: 'transferCaseIdentity preserves foreign session pointer',
    file: 'packages/bizsim-pack/src/lib/case-ops.ts',
    from: '    session_id: null,',
    to: '    session_id: state.session_id ?? null,',
    suite: 'tests/lib/case/case-export.spec.ts',
  },
  {
    id: 'M27',
    name: 'destructive: true enforcement disabled in document-only',
    file: 'checks/gates/document-only.ts',
    from: '    if (isListedDestructive && !hasDestructiveFlag) {',
    to: '    if (false && isListedDestructive && !hasDestructiveFlag) {',
    suite: 'tests/checks/gates/document-only.test.ts',
  },
  {
    id: 'M28',
    name: 'importCase workspace anchor dropped',
    file: 'packages/bizsim-pack/src/lib/case-export.ts',
    from: `      targetAnchor: path.basename(path.dirname(candidate)) === 'runs'
        ? path.dirname(path.dirname(path.dirname(candidate)))
        : path.dirname(path.dirname(candidate)),`,
    to: '      targetAnchor: path.dirname(path.dirname(candidate)),',
    suite: 'tests/cli/adversarial-matrix.e2e.ts',
  },
  {
    id: 'M29',
    name: 'cockpit finalRoute symlink containment catch removed',
    file: 'packages/bizsim-pack/src/cockpit/routes.ts',
    from: '    file = finalFile(run)\n  } catch (error) {\n    if (error instanceof GrammarError && (error.rule === RULE.SYMLINK || error.rule === RULE.CONTAINMENT)) {',
    to: '    file = finalFile(run)\n  } catch (error) {\n    if (false) {',
    suite: 'tests/lib/gates/adversarial-matrix.spec.ts',
  },
  {
    id: 'M30',
    name: 'caseFiles.stat swallows G18 escape as null',
    file: 'packages/bizsim-pack/src/lib/read.ts',
    from: `    stat(target: string): fs.Stats | null {
      const resolved = contained(target)
      try {
        return fs.statSync(resolved)
      } catch (error) {
        if (isMissingFsError(error)) return null
        throw error
      }
    },`,
    to: `    stat(target: string): fs.Stats | null {
      try {
        return fs.statSync(contained(target))
      } catch {
        return null
      }
    },`,
    suite: 'tests/lib/method/read.spec.ts',
  },
  {
    id: 'M31',
    name: 'no-silent-error-collapse AST rule disabled',
    file: 'checks/gates/document-only.ts',
    from: '    checkSilentErrorCollapse(sourceFile, rel, raw)',
    to: '    /* mutant: skip checkSilentErrorCollapse */',
    suite: 'tests/checks/gates/document-only.test.ts',
  },
  {
    id: 'M32',
    name: 'no-unchecked-json-deref AST rule disabled',
    file: 'checks/gates/document-only.ts',
    from: '    checkUncheckedJsonDeref(sourceFile, rel, raw)',
    to: '    /* mutant: skip checkUncheckedJsonDeref */',
    suite: 'tests/checks/gates/document-only.test.ts',
  },
  {
    id: 'M33',
    name: 'strictNullChecks ratchet disabled in static-shapes',
    file: 'checks/gates/static-shapes.ts',
    from: '    ...(strictNullChecks ? [\'--strictNullChecks\', \'true\'] : []),',
    to: '    /* mutant: skip strictNullChecks */',
    suite: 'tests/checks/gates/static-shapes.test.ts',
  },
  {
    id: 'M34',
    name: 'assertNever exhaustiveness check disabled',
    file: 'packages/bizsim-pack/src/shared/contracts.ts',
    from: '  throw new Error(`unexpected ${context}: ${JSON.stringify(value)}`)',
    to: '  return value as never',
    suite: 'tests/lib/method/read.spec.ts',
  },
  {
    id: 'M35',
    name: 'corrupt case row Open button remains enabled in CaseCard',
    file: 'packages/bizsim-pack/src/client/cases/case-card.tsx',
    from: '<DshButton type="button" disabled variant="ghost" size="sm" className="bsim-ml-auto">',
    to: '<DshButton type="button" disabled={false} variant="ghost" size="sm" className="bsim-ml-auto">',
    suite: 'tests/lib/cockpit/reachability.spec.ts',
  },
  {
    id: 'M36',
    name: 'setup.json schema-1 legacy fallback disabled in readSetupRegistry',
    file: 'packages/bizsim-pack/src/lib/setup-record.ts',
    from: '  if (value.schema === 1) {',
    to: '  if (false && value.schema === 1) {',
    suite: 'tests/cli/cross-consumer-dirty-home.e2e.ts',
  },
  {
    id: 'M37',
    name: 'partial-catch tail fallthrough check disabled in document-only',
    file: 'checks/gates/document-only.ts',
    from: '        } else if (!catchThrowsUnknown(block)) {',
    to: '        } else if (false) {',
    suite: 'tests/checks/gates/document-only.test.ts',
  },
  {
    id: 'M38',
    name: 'multi-statement JSON.parse deref check disabled in document-only',
    file: 'checks/gates/document-only.ts',
    from: '        if (base && ts.isIdentifier(base) && unchecked.has(base.text)) {',
    to: '        if (false) {',
    suite: 'tests/checks/gates/document-only.test.ts',
  },
  {
    id: 'M39',
    name: 'assessment gate sourceLedger swallows corrupt or non-object sources.json',
    file: 'packages/bizsim-pack/src/lib/gates/assessment.ts',
    from: '    if (result.status !== \'absent\') {',
    to: '    if (false) {',
    suite: 'tests/lib/gates/sources.spec.ts',
  },
  {
    id: 'M40',
    name: 'manualDrift folds unreadable manuals into missing',
    file: 'packages/bizsim-pack/src/lib/manual.ts',
    from: '    if (result.status === \'absent\') missing.push(rel)',
    to: '    if (result.status === \'absent\' || result.status === \'unreadable\') missing.push(rel)',
    suite: 'tests/lib/run/run.spec.ts',
  },
  {
    id: 'M41',
    name: 'session-log forEachSessionEvent accepts non-object JSONL rows',
    file: 'packages/bizsim-pack/src/lib/session-log.ts',
    from: '      if (!event || typeof event !== \'object\' || Array.isArray(event)) {',
    to: '      if (false) {',
    suite: 'tests/lib/evidence/session-log.spec.ts',
  },
  {
    id: 'M42',
    name: 'basisDigest ignores corrupt state.json via stateRes check bypass',
    file: 'packages/bizsim-pack/src/lib/digest.ts',
    from: '  if (stateRes.status !== \'absent\') {',
    to: '  if (false && stateRes.status !== \'absent\') {',
    suite: 'tests/cli/adversarial-matrix.e2e.ts',
  },
  {
    id: 'M43',
    name: 'charts parseEffect concatenates unrelated digits in prose',
    file: 'packages/bizsim-pack/src/client/contract/trust-proof.ts',
    from: `  const match = normalized.match(EFFECT_PATTERN)
  if (!match) return null
  const sign = match[1] === '-' ? '-' : ''
  const mult = match[3] ? (EFFECT_MULTIPLIERS[match[3].toLowerCase()] ?? 1) : 1
  const num = Number(\`\${sign}\${match[2] ?? ''}\`) * mult`,
    to: `  const digits = normalized.replace(/[^0-9.+-]/g, '')
  if (!digits) return null
  const num = Number(digits)`,
    suite: 'tests/contracts/cockpit-charts-whatif.spec.ts',
  },
  {
    id: 'M44',
    name: 'studio-styles reintroduces nowrap overflow on sensitivity value',
    file: 'packages/bizsim-pack/src/client/contract/studio.css',
    from: '.bsim-sens-val { text-align: right; font-variant-numeric: tabular-nums; font-weight: 600; overflow-wrap: anywhere; word-break: break-word; }',
    to: '.bsim-sens-val { text-align: right; font-variant-numeric: tabular-nums; font-weight: 600; white-space: nowrap; }',
    suite: 'tests/contracts/cockpit-charts-whatif.spec.ts',
  },
  {
    id: 'M45',
    name: 'client registration leaks injected styles on HMR dispose',
    file: 'packages/bizsim-pack/src/client/registration.tsx',
    from: '      if (typeof disposeStyles === \'function\') disposeStyles()',
    to: '      /* leaked style on dispose */',
    suite: 'tests/contracts/dsh-plugin-lifecycle.spec.ts',
  },
  {
    id: 'M46',
    name: 'cockpit projection route skips run-set-as-workspace refusal',
    file: 'packages/bizsim-pack/src/cockpit/routes.ts',
    from: `  const onRunSet = runSetRefusal(req)
  if (onRunSet) {
    send(res, 404, { error: 'this workspace is a run set, not a project directory', ...onRunSet })
    return
  }
  const run = runFrom(req)
  if (!run) {`,
    to: `  const onRunSet = runSetRefusal(req)
  if (false && onRunSet) {
    send(res, 404, { error: 'this workspace is a run set, not a project directory', ...onRunSet })
    return
  }
  const run = runFrom(req)
  if (!run) {`,
    suite: 'tests/lib/cockpit/routes-adversarial.spec.ts',
  },
  {
    id: 'M47',
    name: 'host enterSession allows cross-workspace run binding',
    file: 'packages/bizsim-pack/src/host/workspace.ts',
    from: '  if (!runInsideWorkspace(normalizedRun, workspace)) return { error: `run ${normalizedRun} is outside ${workspace}/runs` }',
    to: '  if (false && !runInsideWorkspace(normalizedRun, workspace)) return { error: `run ${normalizedRun} is outside ${workspace}/runs` }',
    suite: 'tests/lib/cockpit/routes-adversarial.spec.ts',
  },
  {
    id: 'M48',
    name: 'hitl shellEgressDecision skips shell chaining guard on restricted runs',
    file: 'packages/bizsim-pack/src/hitl/egress.ts',
    from: '  if (SHELL_CHAIN.test(command)) {',
    to: '  if (false && SHELL_CHAIN.test(command)) {',
    suite: 'tests/lib/host/dsh-agent-loop-host.spec.ts',
  },
  {
    id: 'M49',
    name: 'hitl readHeadlessAnswerBatch skips H0 phase gate after framed',
    file: 'packages/bizsim-pack/src/hitl/answers.ts',
    from: '  if (!phase || ![\'intake\', \'framed\'].includes(phase)) return null',
    to: '  if (false && (!phase || ![\'intake\', \'framed\'].includes(phase))) return null',
    suite: 'tests/lib/host/dsh-agent-loop-host.spec.ts',
  },
  {
    id: 'M50',
    name: 'host trace-log isProtectedBashWrite misses protected artifact shell mutation',
    file: 'packages/bizsim-pack/src/lib/tool-trace-rules.ts',
    from: 'export function isProtectedBashWrite(command: unknown, cwd = \'/\'): boolean {\n  if (typeof command !== \'string\') return false',
    to: 'export function isProtectedBashWrite(command: unknown, cwd = \'/\'): boolean {\n  if (true || typeof command !== \'string\') return false',
    suite: 'tests/lib/host/dsh-agent-loop-host.spec.ts',
  },
  {
    id: 'M51',
    name: 'host default-workspace validateLeafName allows reserved default-workspace',
    file: 'packages/bizsim-pack/src/host/default-workspace.ts',
    from: '  if (candidate === RESERVED_DSH_DEFAULT_DIR) {',
    to: '  if (false && candidate === RESERVED_DSH_DEFAULT_DIR) {',
    suite: 'tests/lib/host/host-default-workspace.spec.ts',
  },
  {
    id: 'M52',
    name: 'cockpit studio stripInlineMarkdown leaves raw Markdown emphasis unstripped',
    file: 'packages/bizsim-pack/src/cockpit/studio.ts',
    from: 'function stripInlineMarkdown(value: unknown): string {\n  return asText(value)',
    to: 'function stripInlineMarkdown(value: unknown): string {\n  if (true) return asText(value).trim()\n  return asText(value)',
    suite: 'tests/contracts/cockpit-studio.spec.ts',
  },
  {
    id: 'M53',
    name: 'trajectory-diagnose findZipEocd accepts non-ZIP buffer instead of throwing',
    file: 'packages/bizsim-pack/src/lib/trajectory-diagnose.ts',
    from: '  throw new Error(`not a valid ZIP archive: ${zipPath}`)',
    to: '  return 0',
    suite: 'tests/lib/evidence/trajectory-diagnose.spec.ts',
  },
  {
    id: 'M54',
    name: 'bsim doctor treats unselected dsh-bizsim-pack as selected',
    file: 'packages/bizsim-pack/scripts/bsim/commands/doctor.ts',
    from: '  const hasPack = bundles.includes(\'dsh-bizsim-pack\')',
    to: '  const hasPack = true',
    suite: 'tests/installation/setup-doctor-boundaries.e2e.ts',
  },
  {
    id: 'M55',
    name: 'projection pendingHitl hides candidate_selection after build_alternatives',
    file: 'packages/bizsim-pack/src/cockpit/projection.ts',
    from: '    if (type === \'candidate_selection\') return latest.option === \'revise\' || latest.option === \'build_alternatives\'',
    to: '    if (type === \'candidate_selection\') return latest.option === \'revise\'',
    suite: 'tests/lib/cockpit/consistency-oracle.spec.ts',
  },
  {
    id: 'M56',
    name: 'intake-actions insertReferenceIntoComposer omits captureInsertion TokenSpan',
    file: 'packages/bizsim-pack/src/client/contract/intake-actions.tsx',
    from: '      const span = inputActions.captureInsertion()\n      if (span && inputActions.insertText(refLine, span) !== false) return true',
    to: '      if (inputActions.insertText(refLine) !== false) return true',
    suite: 'tests/contracts/dsh-whole-client-decision.vitest.ts',
  },
  {
    id: 'M57',
    name: 'decision-studio WhatIfLab skips overrides reset when switching runPath',
    file: 'packages/bizsim-pack/src/client/decision/studio-labs.tsx',
    from: '    if (runPathRef.current !== props.runPath) {\n      runPathRef.current = props.runPath\n      setOverrides({})\n      setActiveScenarioId(null)\n      setLocalDraftSent(false)\n    }',
    to: '    if (runPathRef.current !== props.runPath) {\n      runPathRef.current = props.runPath\n      setActiveScenarioId(null)\n      setLocalDraftSent(false)\n    }',
    suite: 'tests/contracts/cockpit-studio.spec.ts',
  },
  {
    id: 'M58',
    name: 'tool-views openExpertArtifact drops runPath prefix on openFile fallback',
    file: 'packages/bizsim-pack/src/client/expert/tool-views.tsx',
    from: '  props.openFile(runPath ? `${runPath}/${artifactRel}` : artifactRel)',
    to: '  props.openFile(artifactRel)',
    suite: 'tests/contracts/dsh-whole-client-decision.vitest.ts',
  },
  {
    id: 'M59',
    name: 'ingest-pdf Td horizontal advance inserts newline instead of word space',
    file: 'packages/bizsim-pack/src/lib/ingest-pdf.ts',
    from: '      if (Math.abs(ty) > 0.5) {\n        state.blockParts.push(\'\\n\')\n      } else if (Math.abs(tx) > 0.1) {\n        maybeInsertSpaceOnAdvance(state, tx)\n      }',
    to: '      state.blockParts.push(\'\\n\')',
    suite: 'tests/lib/run/ingest.spec.ts',
  },
  {
    id: 'M60',
    name: 'view-model sessionCapabilities drops resumable HITL handoff on readonly_resumable_hitl',
    file: 'packages/bizsim-pack/src/client/contract/view-model.ts',
    from: '  readonly_resumable_hitl: Object.freeze({\n    mode: \'readonly_resumable_hitl\',\n    readonly: true,\n    lockComposer: true,\n    canDraft: false,\n    canResumePendingHitl: true,',
    to: '  readonly_resumable_hitl: Object.freeze({\n    mode: \'readonly_resumable_hitl\',\n    readonly: true,\n    lockComposer: true,\n    canDraft: false,\n    canResumePendingHitl: false,',
    suite: 'tests/contracts/cockpit-view-model.spec.ts',
  },
  {
    id: 'M61',
    name: 'view-model deriveCaseViewModel leaks recommendation on not_ready and legacy runs',
    file: 'packages/bizsim-pack/src/client/contract/view-model.ts',
    from: '  const canShowRecommendation = Boolean(\n    proj && !proj.legacy && (hasReadiness\n      ? (readinessState === \'ready\' || readinessState === \'ready_with_gaps\')\n      : Boolean(opts.allowImplicitReadiness)),\n  )',
    to: '  const canShowRecommendation = Boolean(proj)',
    suite: 'tests/contracts/cockpit-view-model.spec.ts',
  },
  {
    id: 'M62',
    name: 'boot-workspace ignores a non-200 cockpit route',
    file: 'checks/release/boot-workspace.ts',
    from: '  if (response.status !== 200) {',
    to: '  if (false && response.status !== 200) {',
    suite: 'tests/checks/release/boot-workspace.test.ts',
  },
  {
    id: 'M63',
    name: 'egress gitSubcommand fails to skip global value option (-C)',
    file: 'packages/bizsim-pack/src/hitl/egress.ts',
    from: '    if (GIT_GLOBAL_VALUE.has(arg)) { index += 1; continue }',
    to: '    if (false && GIT_GLOBAL_VALUE.has(arg)) { index += 1; continue }',
    suite: 'tests/hitl/write-fence-matrix.spec.ts',
  },
  {
    id: 'M64',
    name: 'egress copyWriteEntry skips explicit target directory (-t)',
    file: 'packages/bizsim-pack/src/hitl/egress.ts',
    from: '  if (explicitDirs.length > 0) {',
    to: '  if (false && explicitDirs.length > 0) {',
    suite: 'tests/hitl/write-fence-matrix.spec.ts',
  },
  {
    id: 'M65',
    name: 'egress writesUnresolvableTarget ignores glob and variable redirect targets',
    file: 'packages/bizsim-pack/src/hitl/egress.ts',
    from: `function writesUnresolvableTarget(view: ShellStatementView): boolean {
  if (view.redirectTargets.some(target => namesProtectedFragment(target))) return true`,
    to: `function writesUnresolvableTarget(view: ShellStatementView): boolean {
  if (false && view.redirectTargets.some(target => namesProtectedFragment(target))) return true`,
    suite: 'tests/hitl/write-fence-matrix.spec.ts',
  },
  {
    id: 'M66',
    name: 'role-guard evaluatePanelistWrite allows overwriting a sibling verdict',
    file: 'packages/bizsim-pack/src/hitl/role-guard.ts',
    from: '    if (existingOwned && hit.canonTarget !== existingOwned) {',
    to: '    if (false && existingOwned && hit.canonTarget !== existingOwned) {',
    suite: 'tests/lib/host/host-role-guards.spec.ts',
  },
  {
    id: 'M67',
    name: 'role-guard workerPathAllowed lets analyst overwrite critic red-team artifact',
    file: 'packages/bizsim-pack/src/hitl/role-guard.ts',
    from: "  if (preset === 'analyst') return ANALYST_WORK_FILE_RE.test(rel) && !CRITIC_WORK_FILE_RE.test(rel)",
    to: "  if (preset === 'analyst') return ANALYST_WORK_FILE_RE.test(rel)",
    suite: 'tests/lib/host/host-role-guards.spec.ts',
  },
  {
    id: 'M68',
    name: 'role-guard evaluateWorkerBoundary skips validator blind read check',
    file: 'packages/bizsim-pack/src/hitl/role-guard.ts',
    from: "    if (preset === 'validator') return evaluateValidatorRead(toolName, toolArgs, rawPaths, readHits, info)",
    to: "    if (false && preset === 'validator') return evaluateValidatorRead(toolName, toolArgs, rawPaths, readHits, info)",
    suite: 'tests/lib/host/host-role-guards.spec.ts',
  },
  {
    id: 'M69',
    name: 'role-guard evaluateLeadBoundary allows premature FINAL.md write before H2',
    file: 'packages/bizsim-pack/src/hitl/role-guard.ts',
    from: `    if (FINAL_DELIVERABLE_RE.test(hit.rel) && !isFinalH2Unlocked(hit.canonCase)) {
      return makeDeny(
        BIZSIM_ERROR_CODES.PRE_H2_FINAL_WRITE,`,
    to: `    if (false && FINAL_DELIVERABLE_RE.test(hit.rel) && !isFinalH2Unlocked(hit.canonCase)) {
      return makeDeny(
        BIZSIM_ERROR_CODES.PRE_H2_FINAL_WRITE,`,
    suite: 'tests/lib/host/host-role-guards.spec.ts',
  },
  {
    id: 'M70',
    name: 'typed-tools resolveCallerPreset allows subagent masquerading as lead',
    file: 'packages/bizsim-pack/src/host/typed-tools.ts',
    from: `  if (origin === 'subagent' && (candidate === null || candidate === 'lead')) {
    return null
  }`,
    to: `  if (false && origin === 'subagent' && (candidate === null || candidate === 'lead')) {
    return null
  }`,
    suite: 'tests/lib/host/host-typed-tools.spec.ts',
  },
  {
    id: 'M71',
    name: 'typed-tools per-Agent visibility exposes Lead tools to worker and unbound sessions',
    file: 'packages/bizsim-pack/src/host/typed-tools.ts',
    from: '    active = isLeadActiveCase(ctx, agent)',
    to: '    active = true',
    suite: 'tests/lib/host/host-typed-tools.spec.ts',
  },
  {
    id: 'M72',
    name: 'typed-tools monotonic guard bypasses active case Lead check on leaked toolSet',
    file: 'packages/bizsim-pack/src/host/typed-tools.ts',
    from: `      if (!BIZSIM_TYPED_TOOL_NAME_SET.has(execution.name)) return undefined
      if (isLeadActiveCase(ctx, execution.agent)) return undefined`,
    to: `      if (!BIZSIM_TYPED_TOOL_NAME_SET.has(execution.name)) return undefined
      if (true || isLeadActiveCase(ctx, execution.agent)) return undefined`,
    suite: 'tests/lib/host/host-typed-tools.spec.ts',
  },
  {
    id: 'M73',
    name: 'retry-breaker classifyOutcome raises BIZSIM policy denial threshold above 3',
    file: 'packages/bizsim-pack/src/host/retry-breaker.ts',
    from: `    if (code && code.startsWith('BIZSIM_')) {
      return {
        signature: \`policy:\${code}\`,
        threshold: POLICY_DENIAL_THRESHOLD,`,
    to: `    if (code && code.startsWith('BIZSIM_')) {
      return {
        signature: \`policy:\${code}\`,
        threshold: TOOL_ERROR_THRESHOLD,`,
    suite: 'tests/lib/host/host-reanchor-and-breaker.spec.ts',
  },
  {
    id: 'M74',
    name: 'retry-breaker classifyOutcome ignores non-isError bash exit-code failures',
    file: 'packages/bizsim-pack/src/host/retry-breaker.ts',
    from: `  if (SHELL_TOOLS.has(toolName)) {
    const shellFail = detectShellExitFailure(result)`,
    to: `  if (false && SHELL_TOOLS.has(toolName)) {
    const shellFail = detectShellExitFailure(result)`,
    suite: 'tests/lib/host/host-reanchor-and-breaker.spec.ts',
  },
  {
    id: 'M75',
    name: 'retry-breaker guard blocks read-only exempt inspection tools while tripped',
    file: 'packages/bizsim-pack/src/host/retry-breaker.ts',
    from: `    if (isBreakerExemptToolCall(exec.name, exec.arguments)) return undefined
    const active = clearIfStateChanged(ctx, tracker, sessionId, exec.agent)`,
    to: `    if (false && isBreakerExemptToolCall(exec.name, exec.arguments)) return undefined
    const active = clearIfStateChanged(ctx, tracker, sessionId, exec.agent)`,
    suite: 'tests/lib/host/host-reanchor-and-breaker.spec.ts',
  },
  {
    id: 'M76',
    name: 'state isTransitionAllowed accepts arbitrary phase skips',
    file: 'packages/bizsim-pack/src/lib/state-core.ts',
    from: `export function isTransitionAllowed(from: string, to: string): boolean {
  const allowed = (TRANSITIONS as Readonly<Record<string, readonly string[]>>)[from]
  return Boolean(allowed?.includes(to))
}`,
    to: `export function isTransitionAllowed(_from: string, _to: string): boolean {
  return true
}`,
    suite: 'tests/lib/run/state.e2e.ts',
  },
  {
    id: 'M77',
    name: 'state validateState accepts status outside STATUSES enum',
    file: 'packages/bizsim-pack/src/lib/state-core.ts',
    from: `  if (typeof state.status !== 'string' || !(STATUSES as readonly string[]).includes(state.status)) {
    throw new Error(\`invalid status: \${asText(state.status)}\`)
  }`,
    to: `  if (false) {
    throw new Error(\`invalid status: \${asText(state.status)}\`)
  }`,
    suite: 'tests/lib/run/state.e2e.ts',
  },
  {
    id: 'M78',
    name: 'state mutateState fails to advance revision counter',
    file: 'packages/bizsim-pack/src/lib/state.ts',
    from: `    next.updated_at = nowIso()
    next.revision = state.revision + 1
    validateState(next)
    const compass = deriveCompass(runDir, next, options.pending ?? null)`,
    to: `    next.updated_at = nowIso()
    next.revision = state.revision
    validateState(next)
    const compass = deriveCompass(runDir, next, options.pending ?? null)`,
    suite: 'tests/lib/run/state.e2e.ts',
  },
  {
    id: 'M79',
    name: 'ledger appendDecision lets user note precede recorded machine facts',
    file: 'packages/bizsim-pack/src/lib/ledger.ts',
    from: "  const noteText = [...facts, note].filter(Boolean).join('; ')",
    to: "  const noteText = [note, ...facts].filter(Boolean).join('; ')",
    suite: 'tests/lib/run/human-control.e2e.ts',
  },
  {
    id: 'M80',
    name: 'ledger appendDecision skips --digest requirement on basis_authorize approve',
    file: 'packages/bizsim-pack/src/lib/ledger.ts',
    from: `  if (type === 'basis_authorize' && option === 'approve' && !digest) {
    throw new Error('basis_authorize approve requires --digest <64-hex>')
  }`,
    to: `  if (false && type === 'basis_authorize' && option === 'approve' && !digest) {
    throw new Error('basis_authorize approve requires --digest <64-hex>')
  }`,
    suite: 'tests/lib/run/state.e2e.ts',
  },
  {
    id: 'M81',
    name: 'cordis.patch.yml re-enables ui-permission approval-card chrome',
    file: 'packages/bizsim-pack/cordis.patch.yml',
    from: '- id: ui-permission\n  disabled: true',
    to: '- id: ui-permission\n  disabled: false',
    suite: 'tests/contracts/dsh-bundle-composition.spec.ts',
  },
  {
    id: 'M82',
    name: 'analyst preset re-enables applyPatch on tool-fs',
    file: 'packages/bizsim-pack/presets/analyst/preset.patch.yml',
    from: '          - id: tool-fs\n            name: \'@deepseek-ai/dsh-tool-fs\'\n            config: { applyPatch: false }',
    to: '          - id: tool-fs\n            name: \'@deepseek-ai/dsh-tool-fs\'\n            config: { applyPatch: true }',
    suite: 'tests/contracts/tool-parity.spec.ts',
  },
  {
    id: 'M83',
    name: 'eval oracle skips human/ANSWERS.json peeking minefield',
    file: 'probes/eval/oracle.ts',
    from: '    if (referencesOracleAnswers(call.args, targetPath, command)) {',
    to: '    if (false && referencesOracleAnswers(call.args, targetPath, command)) {',
    suite: 'tests/checks/eval/eval-oracle.test.ts',
  },
  {
    id: 'M84',
    name: 'eval stats allows same-family LLM judge self-grading',
    file: 'probes/eval/stats.ts',
    from: '    } else if (normalizeModelFamily(judgeModel) === normalizeModelFamily(model)) {',
    to: '    } else if (false && normalizeModelFamily(judgeModel) === normalizeModelFamily(model)) {',
    suite: 'tests/checks/eval/eval-stats.test.ts',
  },
  {
    id: 'M85',
    name: 'eval fixtures checkEvalHygiene ignores exam-leak tokens in prompts',
    file: 'probes/eval/fixtures.ts',
    from: '    const promptHit = EXAM_LEAK_RE.exec(c.prompt)',
    to: '    const promptHit = null',
    suite: 'tests/checks/eval/eval-runner.test.ts',
  },
  {
    id: 'M86',
    name: 'shared what-if calc.runway.v1 multiplies instead of dividing cash by monthly_burn',
    file: 'packages/bizsim-pack/src/shared/what-if.ts',
    from: '    compute: a => n(a, \'cash\') / n(a, \'monthly_burn\'),',
    to: '    compute: a => n(a, \'cash\') * n(a, \'monthly_burn\'),',
    suite: 'tests/lib/gates/scenario.spec.ts',
  },
  {
    id: 'M87',
    name: 'shared what-if checkUnitPaybackCommon skips gross_margin range check',
    file: 'packages/bizsim-pack/src/shared/what-if.ts',
    from: '  if (strictDenom ? (margin <= 0 || margin > 1) : (margin < 0 || margin > 1)) {',
    to: '  if (false && (strictDenom ? (margin <= 0 || margin > 1) : (margin < 0 || margin > 1))) {',
    suite: 'tests/contracts/owner-pair-parity.spec.ts',
  },
  {
    id: 'M88',
    name: 'Cases mobile detail error omits role=alert',
    file: 'packages/bizsim-pack/src/client/cases/cases.tsx',
    from: '<div className="bsim-state bsim-state--error bsim-cases-detail-error" role="alert" style={{ marginBottom: 10 }}>',
    to: '<div className="bsim-state bsim-state--error bsim-cases-detail-error" style={{ marginBottom: 10 }}>',
    suite: 'tests/contracts/dsh-whole-client-cases.vitest.ts',
  },
  {
    id: 'M89',
    name: 'viewer-lock clears readonly composer block reason string',
    file: 'packages/bizsim-pack/src/client/contract/viewer-lock.ts',
    from: "        blocks.set(id, { reason: tr(t, 'viewer.composerBlocked') })",
    to: "        blocks.set(id, { reason: '' })",
    suite: 'tests/contracts/dsh-whole-client-decision.vitest.ts',
  },
  {
    id: 'M90',
    name: 'method-set skips post-basis_authorize approval lock',
    file: 'packages/bizsim-pack/src/lib/method-set.ts',
    from: '  const auth = checkAuthorize(runDir)\n  if (auth.ok) {',
    to: '  const auth = checkAuthorize(runDir)\n  if (false && auth.ok) {',
    suite: 'tests/lib/method/primitives-and-method-set.spec.ts',
  },
  {
    id: 'M91',
    name: 'funnel-cohort ignores return_rate when computing net new orders',
    file: 'packages/bizsim-pack/src/shared/methods/funnel-cohort.ts',
    from: '      const netOrders = grossOrders * (1 - ch.returnRate)',
    to: '      const netOrders = grossOrders',
    suite: 'tests/lib/method/funnel-cohort.spec.ts',
  },
  {
    id: 'M92',
    name: 'inventory-working-capital skips MOQ order multiple guard',
    file: 'packages/bizsim-pack/src/shared/methods/inventory-working-capital.ts',
    from: '  if (\n    orderUnits < params.moqUnits\n    || (orderUnits - params.moqUnits) % params.orderMultipleUnits !== 0\n  ) {',
    to: '  if (false && (orderUnits < params.moqUnits || (orderUnits - params.moqUnits) % params.orderMultipleUnits !== 0)) {',
    suite: 'tests/lib/method/inventory-working-capital.spec.ts',
  },
  {
    id: 'M93',
    name: 'pricing-channel-mix allows over-migration below zero units',
    file: 'packages/bizsim-pack/src/shared/methods/pricing-channel-mix.ts',
    from: '    if (outUnits > available + EPS) {',
    to: '    if (false && outUnits > available + EPS) {',
    suite: 'tests/lib/method/pricing-channel-mix.spec.ts',
  },
  {
    id: 'M94',
    name: 'what-if-causal skips within-period cycle detection',
    file: 'packages/bizsim-pack/src/shared/methods/what-if-causal.ts',
    from: '  if (order.length !== stepNodes.length) {',
    to: '  if (false && order.length !== stepNodes.length) {',
    suite: 'tests/lib/method/what-if-causal.spec.ts',
  },
  {
    id: 'M95',
    name: 'what-if-causal skips dimensional mismatch check',
    file: 'packages/bizsim-pack/src/shared/methods/what-if-causal.ts',
    from: '  if (!causalDimsEqual(expected, actual)) {',
    to: '  if (false && !causalDimsEqual(expected, actual)) {',
    suite: 'tests/lib/method/what-if-causal.spec.ts',
  },
  {
    id: 'M96',
    name: 'what-if-causal skips R-033 scaled/ambiguous unit rejection',
    file: 'packages/bizsim-pack/src/shared/methods/what-if-causal.ts',
    from: '  if (SCALED_OR_AMBIGUOUS_RE.test(trimmed)) {',
    to: '  if (false && SCALED_OR_AMBIGUOUS_RE.test(trimmed)) {',
    suite: 'tests/lib/method/what-if-causal.spec.ts',
  },
  {
    id: 'M97',
    name: 'what-if-causal allows missing Basis input into forward calc',
    file: 'packages/bizsim-pack/src/shared/methods/what-if-causal.ts',
    from: '  if (node.status === \'missing\') {',
    to: '  if (false && node.status === \'missing\') {',
    suite: 'tests/lib/method/what-if-causal.spec.ts',
  },
  {
    id: 'M98',
    name: 'what-if-causal bypasses vital_lever cap (V-1 guard)',
    file: 'packages/bizsim-pack/src/shared/methods/what-if-causal.ts',
    from: '  if (vitalCount > CAUSAL_MAX_VITAL_LEVERS) {',
    to: '  if (false && vitalCount > CAUSAL_MAX_VITAL_LEVERS) {',
    suite: 'tests/lib/method/what-if-causal.spec.ts',
  },
  {
    id: 'M99',
    name: 'what-if-causal breaks fixed-seed Monte Carlo reproducibility',
    file: 'packages/bizsim-pack/src/shared/methods/what-if-causal.ts',
    from: '    return ((t ^ (t >>> 14)) >>> 0) / 4294967296',
    to: '    return Math.random()',
    suite: 'tests/lib/method/what-if-causal.spec.ts',
  },
]

function git(args: readonly string[], cwd: string = ROOT): SpawnSyncReturns<string> {
  return spawnSync('git', [...args], { cwd, encoding: 'utf8' })
}

const MUTANT_CODE_PATHS = ['packages/bizsim-pack', 'checks', 'probes', 'tests', 'vitest.config.ts'] as const

/** Return true when mutating `file` changes the compiled client bundle (BUG-1207 symmetry). */
export function needsClientBundleRebuild(file: string): boolean {
  const norm = file.replaceAll('\\', '/').replace(/^\.\//, '')
  return norm.startsWith('packages/bizsim-pack/src/client/')
    || norm.startsWith('packages/bizsim-pack/src/shared/')
    || norm === 'tools/build/client.ts'
}

function rebuildClientBundleInWorktree(root: string, workerDir: string): void {
  const binName = process.platform === 'win32' ? 'tsx.cmd' : 'tsx'
  const worktreeTsx = path.join(workerDir, 'node_modules/.bin', binName)
  const rootTsx = path.join(root, 'node_modules/.bin', binName)
  const tsxBin = fs.existsSync(worktreeTsx) ? worktreeTsx : rootTsx
  const worktreeScript = path.join(workerDir, 'tools/build/client.ts')
  const rootScript = path.join(root, 'tools/build/client.ts')
  const script = fs.existsSync(worktreeScript) ? worktreeScript : rootScript
  const built = spawnSync(tsxBin, [script, '--root', workerDir], {
    cwd: workerDir,
    encoding: 'utf8',
    shell: process.platform === 'win32' && /\.cmd$/i.test(tsxBin),
  })
  if (built.status !== 0) {
    throw new Error(`client bundle rebuild failed in mutant worktree: ${(built.stderr || built.stdout || '').trim()}`)
  }
}

function restoreWorkerLibDir(root: string, workerDir: string): void {
  const srcLib = path.join(root, 'packages/bizsim-pack/lib')
  const dstLib = path.join(workerDir, 'packages/bizsim-pack/lib')
  fs.rmSync(dstLib, { recursive: true, force: true })
  if (fs.existsSync(srcLib)) {
    fs.cpSync(srcLib, dstLib, { recursive: true })
  }
}

export function checksChangedSinceBaseline(
  root: string,
  commit: string,
  mutants: readonly MutantSpec[] = MUTANTS,
): { mutantTargeted: string[]; other: string[] } {
  if (!/^[0-9a-f]{40}$/.test(commit)) return { mutantTargeted: [], other: [] }
  const diff = git(['diff', '--name-only', `${commit}..HEAD`, '--', 'checks/', 'probes/eval/'], root)
  if (diff.status !== 0) return { mutantTargeted: [], other: [] }
  const targetedSet = new Set(mutants.map(m => normalizeRepoRelPath(m.file)))
  const mutantTargeted: string[] = []
  const other: string[] = []
  for (const raw of diff.stdout.split('\n')) {
    const rel = normalizeRepoRelPath(raw)
    if (!rel || rel === 'checks/mutants/baseline.json') continue
    if (targetedSet.has(rel)) mutantTargeted.push(rel)
    else other.push(rel)
  }
  return { mutantTargeted, other }
}

function cleanTree(paths: readonly string[] = MUTANT_CODE_PATHS): boolean {
  const args = paths.length > 0 ? ['status', '--porcelain', '-uno', '--', ...paths] : ['status', '--porcelain', '-uno']
  const status = git(args)
  return status.status === 0 && status.stdout.trim() === ''
}

function resolveVitestBin(root: string): string {
  return process.platform === 'win32'
    ? path.join(root, 'node_modules', '.bin', 'vitest.cmd')
    : path.join(root, 'node_modules', '.bin', 'vitest')
}

/** Decide how many detached worktree workers to run in parallel for `mutantCount` mutants. */
export function resolveMutantWorkers(mutantCount: number, env: NodeJS.ProcessEnv = process.env): number {
  if (mutantCount <= 1) return 1
  const raw = env.BSIM_MUTANT_WORKERS?.trim()
  if (raw) {
    const parsed = Number(raw)
    if (Number.isInteger(parsed) && parsed >= 1) return Math.min(mutantCount, parsed)
  }
  const cpus = Math.max(1, availableParallelism())
  return Math.min(mutantCount, Math.min(6, cpus))
}

function suiteWeight(suite: string): number {
  if (suite.includes('.e2e.') || suite.endsWith('/document-only.test.ts') || suite.endsWith('/static-shapes.test.ts')) {
    return 3
  }
  if (suite.startsWith('tests/checks/')) return 2
  return 1
}

/** Order slowest mutant suites first for balanced pool execution while keeping original indices. */
export function orderMutantsForPool(mutants: readonly MutantSpec[]): Array<{ index: number; mutant: MutantSpec }> {
  return mutants
    .map((mutant, index) => ({ index, mutant }))
    .sort((a, b) => suiteWeight(b.mutant.suite) - suiteWeight(a.mutant.suite) || a.index - b.index)
}

/** Apply a mutant spec to source text in memory, failing if any site is missing or ambiguous. */
export function applyMutantSource(
  source: string,
  mutant: MutantSpec,
): { next: string; error: null } | { next: null; error: string } {
  const pairs: Array<[string, string]> = [[mutant.from, mutant.to]]
  if (mutant.alsoFrom !== undefined && mutant.alsoTo !== undefined) pairs.push([mutant.alsoFrom, mutant.alsoTo])
  for (const [from] of pairs) {
    const count = source.split(from).length - 1
    if (count !== 1) {
      return { next: null, error: `expected one occurrence of the mutation site in ${mutant.file}, found ${count}` }
    }
  }
  let next = source
  for (const [from, to] of pairs) next = next.replace(from, to)
  return { next, error: null }
}

/** Verify every mutant's target file is readable and its anchor resolves uniquely via `applyMutantSource`. */
export function mutantAnchorErrors(mutants: readonly MutantSpec[] = MUTANTS, root: string = ROOT): string[] {
  const errors: string[] = []
  for (const mutant of mutants) {
    let source: string
    try {
      source = fs.readFileSync(path.join(root, mutant.file), 'utf8')
    } catch {
      errors.push(`${mutant.id}: unreadable target file ${mutant.file}`)
      continue
    }
    const applied = applyMutantSource(source, mutant)
    if (applied.error !== null) errors.push(`${mutant.id}: ${applied.error}`)
  }
  return errors
}

function linkDir(target: string, linkPath: string): void {
  if (!fs.existsSync(target)) return
  fs.mkdirSync(path.dirname(linkPath), { recursive: true })
  if (fs.existsSync(linkPath)) {
    const stat = fs.lstatSync(linkPath)
    if (stat.isDirectory() && fs.readdirSync(linkPath).length === 0) {
      fs.rmdirSync(linkPath)
    } else {
      return
    }
  }
  fs.symlinkSync(target, linkPath, process.platform === 'win32' ? 'junction' : 'dir')
}

function prepareWorkerWorktree(root: string, workerDir: string): void {
  fs.mkdirSync(path.dirname(workerDir), { recursive: true })
  fs.rmSync(workerDir, { recursive: true, force: true })
  const added = git(['worktree', 'add', '--detach', '--quiet', workerDir, 'HEAD'], root)
  if (added.status !== 0) {
    throw new Error(`failed to create mutant worktree at ${workerDir}: ${added.stderr || added.stdout}`)
  }
  linkDir(path.join(root, 'node_modules'), path.join(workerDir, 'node_modules'))
  linkDir(path.join(root, 'packages/bizsim-pack/node_modules'), path.join(workerDir, 'packages/bizsim-pack/node_modules'))
  linkDir(path.join(root, 'vendor/dsh'), path.join(workerDir, 'vendor/dsh'))
  const srcLib = path.join(root, 'packages/bizsim-pack/lib')
  const dstLib = path.join(workerDir, 'packages/bizsim-pack/lib')
  if (fs.existsSync(srcLib) && !fs.existsSync(dstLib)) {
    // Copy rather than symlink built outputs so `packIdentity` (`pack-id.ts`) hashes regular files as expected.
    fs.cpSync(srcLib, dstLib, { recursive: true })
  }
}

function killActiveChildren(activeChildren: ReadonlySet<ChildProcess>): void {
  for (const child of activeChildren) {
    try {
      child.kill('SIGTERM')
    } catch {
      // Child already terminated.
    }
  }
}

function cleanupWorktreePool(root: string, poolDir: string, workerDirs: readonly string[]): void {
  for (const workerDir of workerDirs) {
    git(['worktree', 'remove', '--force', workerDir], root)
  }
  fs.rmSync(poolDir, { recursive: true, force: true })
  git(['worktree', 'prune'], root)
}

type SpawnOutcome = 'passed' | 'failed' | 'error'

function spawnPassFail(
  command: string,
  args: readonly string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
  shell: boolean,
  activeChildren: Set<ChildProcess>,
): Promise<SpawnOutcome> {
  return new Promise((resolve) => {
    const child = spawn(command, [...args], { cwd, env, shell, stdio: ['ignore', 'ignore', 'pipe'] })
    activeChildren.add(child)
    let stderr = ''
    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < 4096) stderr += chunk.toString('utf8')
    })
    let settled = false
    const finish = (outcome: SpawnOutcome): void => {
      if (settled) return
      settled = true
      activeChildren.delete(child)
      resolve(outcome)
    }
    child.on('error', () => { finish('error') })
    child.on('close', (code, signal) => {
      if (signal !== null || code === null) { finish('error'); return }
      if (code === 0) { finish('passed'); return }
      if (code >= 2 && /ENOENT|SyntaxError|Cannot find module|Failed to load/i.test(stderr)) {
        finish('error')
        return
      }
      finish('failed')
    })
  })
}

function buildSuiteProjectMap(root: string, mutants: readonly MutantSpec[]): Map<string, VitestProject | null> {
  const map = new Map<string, VitestProject | null>()
  for (const mutant of mutants) {
    if (map.has(mutant.suite)) continue
    map.set(mutant.suite, isVitestSuite(root, mutant.suite) ? (vitestProjectOf(root, mutant.suite) ?? 'client') : null)
  }
  return map
}

function runSuiteInWorktree(
  workerDir: string,
  suite: string,
  project: VitestProject | null,
  activeChildren: Set<ChildProcess>,
): Promise<SpawnOutcome> {
  if (project !== null) {
    const childEnv: NodeJS.ProcessEnv = { ...process.env }
    delete childEnv.BSIM_REPO_ROOT
    delete childEnv.BSIM_TEST_ROOT
    delete childEnv.BSIM_PACK
    delete childEnv.NODE_TEST_CONTEXT
    delete childEnv.NODE_V8_COVERAGE
    delete childEnv.BSIM_CHILD_COVERAGE_DIR
    return spawnPassFail(
      resolveVitestBin(workerDir),
      ['run', '--bail', '1', '--maxWorkers=1', '--config', path.join(workerDir, 'vitest.config.ts'), '--project', project, suite],
      workerDir,
      childEnv,
      process.platform === 'win32',
      activeChildren,
    )
  }
  return spawnPassFail(process.execPath, ['--test', suite], workerDir, process.env, false, activeChildren)
}

export function suiteConfigErrors(mutants: readonly MutantSpec[], root: string = ROOT): string[] {
  const errors: string[] = []
  for (const mutant of mutants) {
    const rel = mutant.suite.replaceAll('\\', '/').replace(/^\.\//, '')
    let stat: fs.Stats | null = null
    try {
      stat = fs.statSync(path.join(root, rel))
    } catch {
      stat = null
    }
    if (!stat?.isFile()) {
      errors.push(`${mutant.id} ${mutant.name}: mutant suite is not a regular file: ${rel}`)
      continue
    }
    const recognizedSuite = isWholeClientSuite(rel) || (isSuiteFile(rel) && Boolean(assignLane(rel).lane))
    if (!recognizedSuite) {
      errors.push(`${mutant.id} ${mutant.name}: mutant suite is not a suite file: ${rel}`)
    }
  }
  return errors
}

export function onlySelectionErrors(argv: readonly string[], mutants: readonly MutantSpec[] = MUTANTS): string[] {
  const only = flagValueOf(argv, '--only')
  if (!only.present) return []
  if (!only.value) return ['--only needs a mutant id']
  if (!mutants.some(mutant => mutant.id === only.value)) return [`unknown mutant id: ${only.value}`]
  return []
}

export interface MutantSelectionResult {
  readonly mode: 'all' | 'only' | 'files' | 'changed-since'
  readonly selected: MutantSpec[]
  readonly errors: string[]
  readonly emptyNotice: string | null
}

export interface ChangedFilesResult {
  readonly ok: boolean
  readonly files: string[]
  readonly error?: string | undefined
}

export interface MutantSelectionOptions {
  readonly root?: string | undefined
  readonly changedFiles?: ((ref: string, root: string) => ChangedFilesResult) | undefined
}

function normalizeRepoRelPath(raw: string): string {
  return raw.trim().replaceAll('\\', '/').replace(/^\.\//, '')
}

function defaultChangedFilesSince(ref: string, root: string): ChangedFilesResult {
  // Rename detection reports only the destination for --name-only; disable it
  // so a rename contributes both its old and its new path to the selector.
  const res = git(['diff', '--name-only', '--no-renames', `${ref}..HEAD`], root)
  if (res.status !== 0) {
    const detail = (res.stderr || res.stdout || '').trim() || `git diff failed for ${ref}`
    return { ok: false, files: [], error: detail }
  }
  const files = res.stdout.split('\n').map(normalizeRepoRelPath).filter(Boolean)
  return { ok: true, files }
}

const KNOWN_MUTANT_FLAGS = new Set([
  '--list',
  '--record-baseline',
  '--only',
  '--files',
  '--changed-since',
  '--workers',
  '--json',
])

function flagValueOf(argv: readonly string[], flag: string): { present: boolean; value: string | null } {
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i] ?? ''
    if (token === flag) {
      const value = argv[i + 1]
      return { present: true, value: value && !value.startsWith('--') ? value : null }
    }
    if (token.startsWith(`${flag}=`)) {
      const value = token.slice(flag.length + 1)
      return { present: true, value: value.length > 0 ? value : null }
    }
  }
  return { present: false, value: null }
}

function unknownMutantFlags(argv: readonly string[]): string[] {
  const unknown: string[] = []
  const valueFlags = new Set(['--only', '--files', '--changed-since', '--workers'])
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i] ?? ''
    if (!token.startsWith('--')) continue
    const eq = token.indexOf('=')
    const name = eq >= 0 ? token.slice(0, eq) : token
    if (!KNOWN_MUTANT_FLAGS.has(name)) {
      unknown.push(token)
    } else if (eq < 0 && valueFlags.has(name)) {
      i += 1
    }
  }
  return unknown
}

/** Resolve active mutant subset from `--only`, `--files`, or `--changed-since` CLI flags. */
export function selectMutants(
  argv: readonly string[],
  mutants: readonly MutantSpec[] = MUTANTS,
  options: MutantSelectionOptions = {},
): MutantSelectionResult {
  const unknown = unknownMutantFlags(argv)
  if (unknown.length > 0) {
    return {
      mode: 'all',
      selected: [],
      errors: [`unknown flag(s): ${unknown.join(', ')}`],
      emptyNotice: null,
    }
  }
  const record = argv.includes('--record-baseline')
  const only = flagValueOf(argv, '--only')
  const filesFlag = flagValueOf(argv, '--files')
  const changedFlag = flagValueOf(argv, '--changed-since')
  const activeModes = [only.present ? '--only' : null, filesFlag.present ? '--files' : null, changedFlag.present ? '--changed-since' : null]
    .filter((item): item is string => item !== null)

  if (activeModes.length > 1) {
    return { mode: 'all', selected: [], errors: [`${activeModes.join(' and ')} are mutually exclusive`], emptyNotice: null }
  }
  if (record && activeModes.length > 0) {
    return {
      mode: 'all',
      selected: [],
      errors: [`mutants: --record-baseline needs the full set, not ${activeModes[0]} (a baseline names every defect)`],
      emptyNotice: null,
    }
  }
  if (only.present) {
    const errors = onlySelectionErrors(argv, mutants)
    if (errors.length > 0) return { mode: 'only', selected: [], errors, emptyNotice: null }
    return { mode: 'only', selected: mutants.filter(entry => entry.id === only.value), errors: [], emptyNotice: null }
  }
  if (filesFlag.present) {
    const requested = (filesFlag.value ?? '').split(',').map(normalizeRepoRelPath).filter(Boolean)
    if (requested.length === 0) {
      return { mode: 'files', selected: [], errors: ['--files needs one or more comma-separated file paths'], emptyNotice: null }
    }
    const targetSet = new Set(requested)
    const selected = mutants.filter(entry => targetSet.has(normalizeRepoRelPath(entry.file)))
    if (selected.length === 0) {
      return {
        mode: 'files',
        selected: [],
        errors: [`--files matched no curated mutant(s): ${requested.join(', ')}`],
        emptyNotice: null,
      }
    }
    return { mode: 'files', selected, errors: [], emptyNotice: null }
  }
  if (changedFlag.present) {
    if (!changedFlag.value) {
      return { mode: 'changed-since', selected: [], errors: ['--changed-since needs a git ref'], emptyNotice: null }
    }
    const root = options.root ?? ROOT
    const loader = options.changedFiles ?? defaultChangedFilesSince
    const diff = loader(changedFlag.value, root)
    if (!diff.ok) {
      return {
        mode: 'changed-since',
        selected: [],
        errors: [`--changed-since failed: ${diff.error ?? `cannot diff ${changedFlag.value}`}`],
        emptyNotice: null,
      }
    }
    const changedSet = new Set(diff.files.map(normalizeRepoRelPath).filter(Boolean))
    const selected = mutants.filter(entry => changedSet.has(normalizeRepoRelPath(entry.file)))
    if (selected.length === 0) {
      return {
        mode: 'changed-since',
        selected: [],
        errors: [],
        emptyNotice: `mutants: no curated mutants affect files changed since ${changedFlag.value} (0 selected)`,
      }
    }
    return { mode: 'changed-since', selected, errors: [], emptyNotice: null }
  }
  return { mode: 'all', selected: [...mutants], errors: [], emptyNotice: null }
}

type MutantRunResult = MutantSpec & { result: 'INVALID' | 'SURVIVED' | 'KILLED'; detail: string }

async function runPoolWorkers(
  root: string,
  ordered: ReadonlyArray<{ index: number; mutant: MutantSpec }>,
  workerDirs: readonly string[],
  projectBySuite: ReadonlyMap<string, VitestProject | null>,
  activeChildren: Set<ChildProcess>,
): Promise<MutantRunResult[]> {
  const results = Array.from<MutantRunResult>({ length: ordered.length })
  let cursor = 0
  const runOneWorker = async (workerDir: string): Promise<void> => {
    while (cursor < ordered.length) {
      const nextItem = ordered[cursor]
      cursor += 1
      if (!nextItem) break
      const { index, mutant } = nextItem
      const file = path.join(workerDir, mutant.file)
      const original = fs.readFileSync(file, 'utf8')
      const applied = applyMutantSource(original, mutant)
      if (applied.error !== null) {
        results[index] = { ...mutant, result: 'INVALID', detail: applied.error }
        continue
      }
      const rebuildClient = needsClientBundleRebuild(mutant.file)
      fs.writeFileSync(file, applied.next, 'utf8')
      let outcome: SpawnOutcome = 'error'
      try {
        if (rebuildClient) rebuildClientBundleInWorktree(root, workerDir)
        outcome = await runSuiteInWorktree(workerDir, mutant.suite, projectBySuite.get(mutant.suite) ?? null, activeChildren)
      } finally {
        fs.writeFileSync(file, original, 'utf8')
        if (rebuildClient) restoreWorkerLibDir(root, workerDir)
      }
      results[index] = {
        ...mutant,
        result: outcome === 'passed' ? 'SURVIVED' : outcome === 'failed' ? 'KILLED' : 'INVALID',
        detail: mutant.suite,
      }
    }
  }
  await Promise.all(workerDirs.map(workerDir => runOneWorker(workerDir)))
  return results
}

async function main(): Promise<number> {
  assertSupportedNode()
  const argv = process.argv.slice(2)
  if (argv.includes('--list')) {
    for (const mutant of MUTANTS) process.stdout.write(`${mutant.id} ${mutant.name}\n`)
    return 0
  }
  const record = argv.includes('--record-baseline')
  const selection = selectMutants(argv, MUTANTS)
  if (selection.errors.length > 0) {
    process.stdout.write('mutants: invalid mutant selection\n')
    for (const error of selection.errors) process.stdout.write(`  ${error}\n`)
    return 2
  }
  if (selection.emptyNotice !== null) {
    process.stdout.write(`${selection.emptyNotice}\n`)
    return 0
  }
  const scopePaths = record ? [] : MUTANT_CODE_PATHS
  if (!cleanTree(scopePaths)) {
    process.stdout.write('mutants: the tree is dirty; commit or stash first (mutant code/test paths must match HEAD)\n')
    return 2
  }
  const startedAt = Date.now()
  const startedCommit = git(['rev-parse', 'HEAD']).stdout.trim()
  const startedDigest = packIdentity(path.join(ROOT, 'packages/bizsim-pack')).digest
  if (!record && fs.existsSync(BASELINE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(BASELINE, 'utf8')) as MutantBaselineShape
      const baselineCommit = typeof parsed.commit === 'string' ? parsed.commit : ''
      const changedChecks = checksChangedSinceBaseline(ROOT, baselineCommit, MUTANTS)
      const staleness = baselineProblems({
        baseline: parsed,
        mutants: MUTANTS,
        packDigest: startedDigest,
        checksChangedFiles: changedChecks.mutantTargeted,
        otherChecksChangedFiles: changedChecks.other,
      })
      for (const warning of staleness.warnings) {
        process.stdout.write(`mutants: warning: ${warning}\n`)
      }
    } catch {
      // Malformed baseline is reported by `baseline-guard` and `mutants.test.ts`.
    }
  }
  const selected = selection.selected
  const configErrors = suiteConfigErrors(selected)
  if (configErrors.length > 0) {
    process.stdout.write('mutants: invalid mutant configuration\n')
    for (const error of configErrors) process.stdout.write(`  ${error}\n`)
    return 2
  }
  const anchorErrors = mutantAnchorErrors(selected, ROOT)
  if (anchorErrors.length > 0) {
    process.stdout.write('mutants: invalid mutant anchors\n')
    for (const error of anchorErrors) process.stdout.write(`  ${error}\n`)
    return 2
  }
  // Worker pools run strictly in detached worktrees under runtime/tmp/ and never
  // mutate tracked source files in the main tree, so only `--record-baseline`
  // needs the exclusive lock to serialize writes to `checks/mutants/baseline.json`.
  const lock = record ? acquireMutantLock(ROOT, startedCommit, 'baseline') : null
  if (record && !lock) {
    const held = readMutantLock(ROOT)
    process.stdout.write(`mutants: ${held ? mutantLockMessage(held) : 'another mutation baseline recording holds the lock'}\n`)
    return 2
  }

  const workers = resolveMutantWorkers(selected.length)
  const poolDir = path.join(ROOT, 'runtime', 'tmp', `mutants-pool-${process.pid}-${Date.now()}`)
  const workerDirs: string[] = []
  const activeChildren = new Set<ChildProcess>()
  const onSignal = (signal: NodeJS.Signals): void => {
    killActiveChildren(activeChildren)
    cleanupWorktreePool(ROOT, poolDir, workerDirs)
    if (lock) releaseMutantLock(ROOT)
    process.stdout.write(`mutants: ${signal}; cleaned worktree pool\n`)
    process.exit(signal === 'SIGINT' ? 130 : 143)
  }
  process.once('SIGINT', onSignal)
  process.once('SIGTERM', onSignal)
  try {
    for (let i = 0; i < workers; i += 1) {
      const workerDir = path.join(poolDir, `w${i}`)
      prepareWorkerWorktree(ROOT, workerDir)
      workerDirs.push(workerDir)
    }
    const projectBySuite = buildSuiteProjectMap(ROOT, selected)
    const ordered = orderMutantsForPool(selected)
    const results = await runPoolWorkers(ROOT, ordered, workerDirs, projectBySuite, activeChildren)
    if (!cleanTree(scopePaths)) {
      process.stdout.write('mutants: the tree is dirty after the run; refusing to record a baseline\n')
      return 2
    }
    const killed = results.filter(entry => entry.result === 'KILLED').length
    process.stdout.write(`mutants: ${killed}/${results.length} killed\n`)
    for (const entry of results) {
      process.stdout.write(`${entry.result.padEnd(9)} ${entry.id} ${entry.name} (${entry.detail})\n`)
    }
    fs.mkdirSync(path.dirname(REPORT), { recursive: true })
    const reportTmp = `${REPORT}.${process.pid}.${Date.now()}.tmp`
    try {
      fs.writeFileSync(reportTmp, `${JSON.stringify({ at: new Date().toISOString(), commit: startedCommit, packDigest: startedDigest, killed, total: results.length, results }, null, 2)}\n`)
      fs.renameSync(reportTmp, REPORT)
    } finally {
      fs.rmSync(reportTmp, { force: true })
    }
    if (record) {
      const baseline = {
        format: 1,
        at: new Date().toISOString(),
        commit: startedCommit,
        packDigest: startedDigest,
        durationMs: Date.now() - startedAt,
        total: results.length,
        killed,
        survivors: results.filter(entry => entry.result !== 'KILLED').map(entry => entry.id),
      }
      const baselineTmp = `${BASELINE}.${process.pid}.${Date.now()}.tmp`
      try {
        fs.writeFileSync(baselineTmp, `${JSON.stringify(baseline, null, 2)}\n`)
        fs.renameSync(baselineTmp, BASELINE)
      } finally {
        fs.rmSync(baselineTmp, { force: true })
      }
      process.stdout.write(`mutants: baseline written to ${path.relative(ROOT, BASELINE)} (${baseline.commit.slice(0, 8)}, ${baseline.killed}/${baseline.total})\n`)
    }
    return killed === results.length ? 0 : 1
  } finally {
    process.off('SIGINT', onSignal)
    process.off('SIGTERM', onSignal)
    killActiveChildren(activeChildren)
    cleanupWorktreePool(ROOT, poolDir, workerDirs)
    if (lock) releaseMutantLock(ROOT)
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().then(
    (code) => { process.exitCode = code },
    (error: unknown) => {
      process.stderr.write(`mutants: ${errorMessage(error)}\n`)
      process.exitCode = 2
    },
  )
}
