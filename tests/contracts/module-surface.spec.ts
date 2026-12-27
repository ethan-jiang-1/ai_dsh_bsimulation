import { test } from 'vitest'
import assert from 'node:assert/strict'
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
