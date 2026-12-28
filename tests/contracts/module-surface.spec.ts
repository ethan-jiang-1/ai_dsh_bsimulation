import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import * as state from '../../packages/bizsim-pack/src/lib/state.ts'
import * as sessionLog from '../../packages/bizsim-pack/src/lib/session-log.ts'
import * as init from '../../packages/bizsim-pack/src/lib/init.ts'
import * as ledger from '../../packages/bizsim-pack/src/lib/ledger.ts'
import * as trace from '../../packages/bizsim-pack/src/lib/trace.ts'
import * as publish from '../../packages/bizsim-pack/src/lib/publish.ts'
import * as hitl from '../../packages/bizsim-pack/src/hitl/answers.ts'

// A flat module surface is a navigation cost: every extra export is a name a
// reader must rule out. These lists are the public API; adding one is a
// deliberate edit, not an accident.
const SURFACES: readonly (readonly [string, Record<string, unknown>, readonly string[]])[] = [
  ['state', state, ['DEFAULT_LANGUAGE', 'LANGUAGES', 'PHASES', 'RUN_SCHEMA_VERSION', 'RUN_TYPES', 'STATUSES', 'SUPPORTED_SCHEMA_MIN', 'TRANSITIONS', 'assertAgentPackCompat', 'assertLanguage', 'assertSimulationMethod', 'describeSupportedSchemaRange', 'effectiveStateSchemaVersion', 'isBlockedRunState', 'isClosedRunState', 'isPostBasisRunState', 'isSupportedSchemaVersion', 'isTransitionAllowed', 'languageOf', 'lockWaitMs', 'mutateState', 'mutateStateWithAudit', 'newState', 'nowIso', 'readState', 'recordSchemaVersionOf', 'sha256', 'simulationMethodOf', 'unsupportedSchemaError', 'validateState', 'withFileLock', 'withGuardedCaseLock', 'withLock', 'writeCurrent', 'writeStateAtomic']],
  ['session-log', sessionLog, ['LOG_CANDIDATES', 'SUPPORTED_GENERATIONS', 'childSessionCandidates', 'classifyTurnEnd', 'describeSessionLookup', 'findSessionDir', 'findSessionEvent', 'forEachSessionEvent', 'hasSessionLog', 'isSessionId', 'isSessionLogName', 'isWorkingDirectoryChangeType', 'listChildSubagents', 'readEvents', 'readSessionHeader', 'readSessionTailText', 'readSessionText', 'resolveSessionLog', 'sessionTimeline', 'sessionsRoot', 'summarizeSessionLog']],
  ['init', init, ['RUN_CLI_SCRIPT', 'expectedRunCliMjs', 'initRun', 'validateRunMdQuestion', 'writeRunCli', 'writeRunMd', 'writeRunRecord']],
  ['ledger', ledger, ['DECISION_OPTIONS', 'DECISION_PHASES', 'DECISION_TYPES', 'FEEDBACK_DISPOSITIONS', 'FEEDBACK_ROUTES', 'FEEDBACK_SOURCES', 'appendCheckLog', 'appendDecision', 'appendFeedback', 'appendJournal', 'checkAppend', 'feedbackAppend', 'journalAppend', 'archivedDecisionLines', 'decisionNoteValue', 'decisionRejection', 'decisionRows', 'hasDecisionTypeAt', 'latestDecision', 'parseDecisionRows', 'pendingBlockRequest']],
  ['trace', trace, ['attachSession', 'canRelinkStaleOwner', 'childSessionsForRun', 'findWorkspaceSessions', 'freezeTraceSummary', 'traceSummaryDocument', 'readTraceSummary', 'releaseOwnerForTakeover', 'traceEvents', 'traceFacts', 'traceRun', 'writeTrace']],
  ['publish', publish, ['publishRun']],
  ['hitl', hitl, ['readHeadlessAnswerBatch', 'readOperatorAnswerBatch', 'validateOperatorAnswerBatch']],
]

for (const [name, module, expected] of SURFACES) {
  test(`${name} keeps its pinned surface`, () => {
    assert.deepEqual(Object.keys(module).sort(), [...expected].sort())
  })
}

const PACK_SRC_DIR = path.resolve(import.meta.dirname, '../../packages/bizsim-pack/src')
const LIB_DIR = path.join(PACK_SRC_DIR, 'lib')

function walkTsFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walkTsFiles(full))
    else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts')) out.push(full)
  }
  return out.sort()
}

function valueImportSpecifiers(sourceText: string, fileName: string): string[] {
  const sf = ts.createSourceFile(fileName, sourceText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const specs: string[] = []
  for (const stmt of sf.statements) {
    if (ts.isImportDeclaration(stmt) && ts.isStringLiteral(stmt.moduleSpecifier)) {
      const clause = stmt.importClause
      if (clause?.phaseModifier === ts.SyntaxKind.TypeKeyword) continue
      const hasDefault = Boolean(clause?.name)
      const named = clause?.namedBindings
      const hasValueNamed = named
        ? ts.isNamespaceImport(named) || named.elements.some(el => !el.isTypeOnly)
        : false
      if (!clause || hasDefault || hasValueNamed) specs.push(stmt.moduleSpecifier.text)
    } else if (ts.isExportDeclaration(stmt) && stmt.moduleSpecifier && ts.isStringLiteral(stmt.moduleSpecifier)) {
      if (stmt.isTypeOnly) continue
      const clause = stmt.exportClause
      const hasValueNamed = !clause || ts.isNamespaceExport(clause) || clause.elements.some(el => !el.isTypeOnly)
      if (hasValueNamed) specs.push(stmt.moduleSpecifier.text)
    }
  }
  return specs
}

function findValueCycles(adjacency: ReadonlyMap<string, readonly string[]>): string[][] {
  let nextIndex = 0
  const index = new Map<string, number>()
  const low = new Map<string, number>()
  const onStack = new Set<string>()
  const stack: string[] = []
  const cycles: string[][] = []

  const visit = (node: string): void => {
    const cur = nextIndex
    nextIndex += 1
    index.set(node, cur)
    low.set(node, cur)
    stack.push(node)
    onStack.add(node)
    for (const next of adjacency.get(node) ?? []) {
      if (!adjacency.has(next)) continue
      if (!index.has(next)) {
        visit(next)
        low.set(node, Math.min(low.get(node)!, low.get(next)!))
      } else if (onStack.has(next)) {
        low.set(node, Math.min(low.get(node)!, index.get(next)!))
      }
    }
    if (low.get(node) === index.get(node)) {
      const scc: string[] = []
      while (stack.length > 0) {
        const member = stack.pop()!
        onStack.delete(member)
        scc.push(member)
        if (member === node) break
      }
      if (scc.length > 1) cycles.push(scc.sort())
    }
  }

  for (const node of [...adjacency.keys()].sort()) {
    if (!index.has(node)) visit(node)
  }
  return cycles
}

test('src/lib has zero static value import cycles (Tarjan SCC)', () => {
  const files = walkTsFiles(LIB_DIR)
  const fileSet = new Set(files)
  const adjacency = new Map<string, string[]>()
  for (const file of files) {
    const targets: string[] = []
    for (const spec of valueImportSpecifiers(fs.readFileSync(file, 'utf8'), file)) {
      if (!spec.startsWith('.')) continue
      const resolved = path.resolve(path.dirname(file), spec)
      if (fileSet.has(resolved)) targets.push(resolved)
    }
    adjacency.set(file, targets)
  }
  const cycles = findValueCycles(adjacency).map(scc => scc.map(f => path.relative(LIB_DIR, f).replaceAll('\\', '/')))
  assert.deepEqual(cycles, [], `unexpected src/lib value SCC(s): ${JSON.stringify(cycles)}`)
  assert.deepEqual(
    findValueCycles(new Map([['a.ts', ['b.ts']], ['b.ts', ['a.ts']]])),
    [['a.ts', 'b.ts']],
    'Tarjan SCC detector must flag synthetic 2-node value cycles',
  )
})

test('src/lib has zero reverse layering imports into host, cockpit, or client', () => {
  const reverseEdges: string[] = []
  for (const file of walkTsFiles(LIB_DIR)) {
    const relFrom = path.relative(PACK_SRC_DIR, file).replaceAll('\\', '/')
    for (const spec of valueImportSpecifiers(fs.readFileSync(file, 'utf8'), file)) {
      if (!spec.startsWith('.')) continue
      const resolved = path.relative(PACK_SRC_DIR, path.resolve(path.dirname(file), spec)).replaceAll('\\', '/')
      if (/^(?:host|cockpit|client)(?:\/|$)/.test(resolved)) {
        reverseEdges.push(`${relFrom} -> ${resolved}`)
      }
    }
  }
  assert.deepEqual(reverseEdges, [], `forbidden src/lib reverse edges: ${JSON.stringify(reverseEdges)}`)
  assert.deepEqual(
    valueImportSpecifiers("import { x } from '../host/trace-log.ts'\nimport type { Y } from '../cockpit/process.ts'\n", 'probe.ts'),
    ['../host/trace-log.ts'],
    'import extractor must keep value imports and skip type-only imports',
  )
})
