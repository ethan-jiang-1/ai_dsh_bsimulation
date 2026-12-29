import fs from 'node:fs'
import path from 'node:path'
import { optionalText, requireDir, requireText, statusOf, validateFlags, type CliCommand } from '../args.ts'
import { caseFiles } from '../../../src/lib/read.ts'
import { isSupportedSchema } from '../../../src/lib/compat.ts'
import { assertAgentPack, checkAgentPack } from '../../../src/lib/gates/agent-pack.ts'
import { compareAgentPack, packIdentity } from '../../../src/lib/pack-id.ts'
import { basisDigest } from '../../../src/lib/digest.ts'
import { initRun } from '../../../src/lib/init.ts'
import { appendCheckLog, checkAppend, pendingBlockRequest } from '../../../src/lib/ledger.ts'
import { latestDecision, reviewRouteProblem } from '../../../src/lib/decisions.ts'
import { traceSummaryDocument } from '../../../src/lib/trace.ts'
import { describeManualDrift } from '../../../src/lib/manual.ts'
import { publishRun } from '../../../src/lib/publish.ts'
import { PHASES, RUN_SCHEMA_VERSION, effectiveStateSchemaVersion, isTransitionAllowed, mutateStateWithAudit, readState, withLock, writeCurrent, type RunState } from '../../../src/lib/state.ts'
import {
  postureFromSettings,
  readRunSettingsResult,
  resolveDeliveryLanguage,
  resolveWorkspaceSimulationMethod,
  runSettingsPath,
} from '../../../src/lib/run-settings.ts'
import { phaseGates, runGates } from '../../../src/lib/check.ts'
import { runSchemaVersion } from '../../../src/lib/gates/read-state.ts'
import { archivedReplacementHint, packRoot } from '../../../src/lib/paths.ts'
import { errorCodeOf, errorMessageOf } from '../../../src/lib/value.ts'
import {
  assertCaseSlug,
  assertRunType,
  defaultCaseSlug,
  ensureRunsDir,
  writeRunSetMarker,
} from '../../../src/lib/case-create.ts'
import { assertNoLegacyCasesEnv, assertWorkspace, runSetDir } from '../workspace.ts'
import { isDirectoryPath } from '../../../src/lib/workspace.ts'
import { assertContainedInbox, assertSafeTextBpBuffer } from '../../../src/lib/ingest.ts'

/** CLI command for `bsim init ...`. */
export const init = {
  usage: 'bsim init --workspace <dir> [--slug <s>] [--bp <path>] [--inbox <dir>] [--type <quick_review|stress_test|decision_review>] [--method <id>] [--language <zh|en>] [--question <text>]',
  positionalMax: 0,
  flags: {
    workspace: { type: 'string', role: 'workspace', missingMessage: 'missing --workspace <project dir>' },
    slug: { type: 'string' },
    bp: { type: 'string' },
    inbox: { type: 'string' },
    type: { type: 'string' },
    method: { type: 'string' },
    language: { type: 'string' },
    question: { type: 'string' },
  },
  run({ flags }) {
    validateFlags(flags, init.flags)
    assertNoLegacyCasesEnv()
    const workspaceInput = requireText(flags, 'workspace', init.flags.workspace.missingMessage)
    const home = (process.env.BSIM_HOME ?? '').trim() || (process.env.DSH_HOME ?? '').trim()
    const workspace = assertWorkspace(path.resolve(workspaceInput), {
      packRoot: packRoot(),
      home: home === '' ? undefined : path.resolve(home),
    })
    // Validate every input before the first write: a usage typo must not leave
    // a run set (or a marker) in the user's project.
    const rawBp = optionalText(flags, 'bp', null)
    const rawInbox = optionalText(flags, 'inbox', null)
    if (rawBp && rawInbox) {
      throw new Error('pass either --bp or --inbox, not both')
    }
    if (!rawBp && !rawInbox) {
      throw new Error('missing --bp <path> or --inbox <dir>')
    }
    let bpPath: string | null = null
    let inboxDir: string | null = null
    if (rawInbox) {
      inboxDir = assertContainedInbox(workspace, rawInbox)
    } else if (rawBp) {
      bpPath = path.resolve(rawBp)
      // bizsim-lint-allow no-raw-case-fs: validates user-supplied external --bp input file before initRun
      if (!fs.existsSync(bpPath) || !fs.statSync(bpPath).isFile()) throw new Error(`BP not found: ${bpPath}`)
      // Readability and text-safety are part of the precheck before creating runs/.
      let bpBytes: Buffer
      try {
        // bizsim-lint-allow no-raw-case-fs: validates external --bp readability and binary safety before creating runs/
        bpBytes = fs.readFileSync(bpPath)
      } catch (error) {
        throw new Error(`BP is not readable: ${bpPath} (${errorCodeOf(error) ?? errorMessageOf(error)})`)
      }
      assertSafeTextBpBuffer(bpBytes, path.basename(bpPath))
    }
    const explicitType = optionalText(flags, 'type', null)
    let runType: string
    if (explicitType !== null) {
      runType = assertRunType(explicitType)
    } else {
      const settingsRes = readRunSettingsResult(workspace)
      if (!settingsRes.ok) throw new Error(settingsRes.error)
      const derived = postureFromSettings(settingsRes.settings)
      if (!derived.run_type) {
        throw new Error(
          `missing --type <quick_review|stress_test|decision_review>; workspace ${runSettingsPath(workspace)} `
          + `pace is "${settingsRes.settings.pace}" and does not select a run type`,
        )
      }
      runType = assertRunType(derived.run_type)
      process.stderr.write(
        `bsim: resolved --type ${runType} from ${runSettingsPath(workspace)} (pace=${settingsRes.settings.pace})\n`,
      )
    }
    const resolvedMethod = resolveWorkspaceSimulationMethod({
      workspace,
      explicit: optionalText(flags, 'method', null),
    })
    const simulationMethod = resolvedMethod.method
    if (resolvedMethod.source === 'settings') {
      process.stderr.write(
        `bsim: resolved --method ${simulationMethod} from ${runSettingsPath(workspace)}\n`,
      )
    }
    // The explicit flag, then the interface locale the cockpit recorded in the
    // workspace settings, then zh. The source is recorded in the run's check log.
    const delivery = resolveDeliveryLanguage({
      workspace,
      explicit: optionalText(flags, 'language', null),
    })
    if (delivery.source === 'default') {
      process.stderr.write(
        `bsim: no interface language recorded in ${runSettingsPath(workspace)}; using ${delivery.language}; pass --language zh|en to override\n`,
      )
    }
    const slug = assertCaseSlug(optionalText(flags, 'slug', defaultCaseSlug()))
    const question = optionalText(flags, 'question', 'TBD in H0.')
    if (typeof question !== 'string' || question.trim() === '' || /[\r\n]/.test(question)) {
      throw new Error('question must be a non-empty single line')
    }
    const runs = runSetDir(workspace)
    const runDir = path.join(runs, `case-${slug}`)
    // bizsim-lint-allow no-raw-case-fs: pre-checks collision and symlinked bootstrap state before creating new run directory
    if (fs.existsSync(runDir)) throw new Error(`case-${slug} already exists in ${runs}; choose another --slug`)
    // When runs/ already exists, keep the pre-init bootstrap check (refuses symlinked runs/.gitignore or runs/.bizsim.json
    // before writing a case); on a clean workspace, defer creating runs/ and its marker until initRun succeeds.
    // bizsim-lint-allow no-raw-case-fs: checks whether workspace runs/ pre-exists before bootstrap write
    const runsExisted = fs.existsSync(runs)
    if (runsExisted) {
      ensureRunsDir(workspace)
      writeRunSetMarker(runs)
    }
    const state = initRun({
      runDir,
      bpPath,
      inboxDir,
      runType,
      language: delivery.language,
      languageSource: delivery.source,
      simulationMethod,
      question,
    })
    if (!runsExisted) {
      ensureRunsDir(workspace)
      writeRunSetMarker(runs)
    }
    process.stdout.write(`${JSON.stringify(statusOf(state), null, 2)}\n`)
    return 0
  },
} satisfies CliCommand

/** CLI command for `bsim status <runDir>`. */
export const status = {
  usage: 'bsim status <runDir>',
  positionalMax: 1,
  flags: {},
  run({ positional, flags }) {
    validateFlags(flags, status.flags)
    const runDir = requireDir(positional[1])
    // Preserve withLock's not-a-run contract for missing or non-directory paths
    // before reading state.json unlocked (BUG-778).
    if (!isDirectoryPath(runDir)) {
      const archived = archivedReplacementHint(runDir)
      if (archived) throw new Error(archived)
      throw new Error(`not a run directory: ${runDir} (state.json and RUN_RECORD.md required)`)
    }
    // Inspect unlocked first: terminal, out-of-range, unpinned, or drifted runs
    // must stay strictly zero-write (no lock file, no CURRENT.md rewrite).
    const initial = readState(runDir)
    const effectiveVersion = effectiveStateSchemaVersion(runDir, initial) ?? 0
    const isTerminal = initial.phase === 'closed' || initial.status === 'superseded'
    const packMatch = compareAgentPack(initial.agent_pack, packIdentity(), initial.pack_accept)
    const canRefreshCompass = isSupportedSchema(effectiveVersion)
      && !isTerminal
      && (packMatch.status === 'match' || packMatch.status === 'accepted')
    // Serialize with advance on active matched/accepted runs so CURRENT.md never
    // publishes a stale snapshot over a concurrent commit.
    const state = canRefreshCompass
      ? withLock(runDir, () => {
        const current = readState(runDir)
        writeCurrent(runDir, current)
        return current
      })
      : initial
    const pack = checkAgentPack(runDir)
    if (!pack.ok) {
      for (const error of pack.errors) process.stderr.write(`bsim: ${error}\n`)
    } else if (pack.note) {
      process.stderr.write(`bsim: ${pack.note}\n`)
    }
    if (!isTerminal && effectiveVersion === RUN_SCHEMA_VERSION) {
      const drift = describeManualDrift(runDir)
      if (drift) process.stderr.write(`bsim: ${drift}\n`)
    }
    const basename = path.basename(runDir)
    if (state.run_id !== basename) {
      process.stderr.write(`bsim: run directory renamed: basename ${basename}, state.run_id ${state.run_id}; no re-identification\n`)
    }
    const problems: string[] = []
    // The compass reads these; a wrong-kind entry is a diagnostic, not silence.
    const compassFiles = caseFiles(runDir)
    for (const rel of ['decisions/DECISIONS.md']) {
      const kind = compassFiles.kind(rel)
      if (kind !== 'missing' && kind !== 'file') {
        const label = kind === 'dir' ? 'a directory' : 'unreadable'
        const line = `${rel} is ${label}, not a regular file`
        if (!problems.includes(line)) problems.push(line)
      }
    }
    const pending = pendingBlockRequest(runDir, problems)
    for (const problem of new Set(problems)) process.stderr.write(`bsim: ${problem}\n`)
    if (pending) {
      process.stderr.write(`bsim: block requested: ${pending}; a human must record block_disposition block|resume|supersede\n`)
    }
    process.stdout.write(`${JSON.stringify(statusOf(state), null, 2)}\n`)
    return problems.length > 0 ? 2 : 0
  },
} satisfies CliCommand

/** CLI command for `bsim advance <runDir> --to <phase>`. */
export const advance = {
  usage: 'bsim advance <runDir> --to <phase>',
  positionalMax: 1,
  flags: {
    to: { type: 'string' },
  },
  run({ positional, flags }) {
    validateFlags(flags, advance.flags)
    const runDir = requireDir(positional[1])
    const state = readState(runDir)
    assertAgentPack(runDir)
    const target = requireText(flags, 'to')
    if (!(PHASES as readonly string[]).includes(target)) throw new Error(`unknown phase: ${target}`)
    if (state.status === 'blocked') {
      const message = 'run is blocked; a human must record block_disposition resume first'
      appendCheckLog(runDir, `advance:${target}`, false, message)
      throw new Error(message)
    }
    if (state.status === 'superseded') throw new Error('run is superseded; it cannot advance')
    // `accepted_working_view` is publish's status, not a phase transition. A
    // same-phase re-advance is an idempotent repair for every other label, but
    // here it would silently demote a published run to `closed_unpublished`.
    if (target === state.phase && target === 'closed' && state.status === 'accepted_working_view') {
      throw new Error('run is already published (accepted_working_view); bsim publish owns this status and advance cannot rewrite it')
    }
    // Re-advancing to the current phase is allowed as an idempotent repair:
    // it re-runs the target gates and normalizes the derived status label
    // (e.g. a legacy `closed` run left at `draft_by_agent`).
    if (target !== state.phase && !isTransitionAllowed(state.phase, target)) {
      throw new Error(`illegal transition: ${state.phase} -> ${target}`)
    }
    // The explicit-H0-confirm boundary applies to every schema, including
    // legacy runs whose filtered gate set skips the frame gate.
    if (target === 'framed') {
      const decision = latestDecision(runDir, 'frame_run', ['intake'])
      if (decision?.option !== 'confirm') {
        const message = decision
          ? `latest frame_run option is ${decision.option}, not confirm`
          : 'no frame_run confirm at intake; the question stays pending'
        appendCheckLog(runDir, 'advance:framed', false, message)
        throw new Error(message)
      }
    }
    // The compass is derived: repair it from the fresh committed state under
    // the writer lock before the gates read it, so a hand-edited CURRENT.md is
    // normalized without ever publishing a stale snapshot over a concurrent commit.
    withLock(runDir, () => {
      const fresh = readState(runDir)
      if (fresh.phase !== state.phase || fresh.revision !== state.revision) {
        throw new Error(
          `run moved while the advance was parked: expected ${state.phase}@${state.revision},`
          + ` found a newer state; rerun bsim advance --to ${target}`,
        )
      }
      writeCurrent(runDir, fresh)
    })
    const effectiveVersion = runSchemaVersion(runDir) ?? 0
    const baseGates = phaseGates(state.run_type, target, effectiveVersion)
    const gates = effectiveVersion >= 1 && !Number.isInteger(state.run_schema_version) && !baseGates.includes('record')
      ? ['record', ...baseGates]
      : baseGates
    if (gates.length > 0) {
      // The transition judges the phase it enters, not the one still on disk.
      const result = runGates(runDir, gates, undefined, { targetPhase: target })
      if (!result.ok) {
        const failed = result.parts.filter(part => !part.ok).map(part => part.name).join(',')
        appendCheckLog(runDir, `advance:${target}`, false, `failed ${failed}: ${result.errors.join('; ')}`)
        throw new Error(`gates failed [${failed}]: ${result.errors.join('; ')}`)
      }
    }
    // The review gate proves a non-stop route exists; this transition check
    // proves the route matches the target and the run type. The rule itself is
    // `lib/decisions.ts:reviewRouteProblem`, so it is testable without a spawn.
    const routeProblem = reviewRouteProblem({
      target,
      runType: state.run_type,
      runSchemaVersion: effectiveVersion,
      phase: state.phase,
      route: latestDecision(runDir, 'review_route', ['reviewed']),
    })
    if (routeProblem) {
      appendCheckLog(runDir, `advance:${target}`, false, routeProblem)
      throw new Error(routeProblem)
    }
    // The frozen summary belongs to the close: the requirement says a closed run
    // keeps it, so it is rendered here and committed with the transition rather
    // than written after it (BUG-791).
    const summary = target === 'closed' ? traceSummaryDocument(runDir) : null
    // The transition and its audit row are one commit (BUG-780).
    const targetPhase = target as RunState['phase']
    const next = mutateStateWithAudit(runDir, (draft) => {
      draft.phase = targetPhase
      draft.status = targetPhase === 'closed' ? 'closed_unpublished' : targetPhase === 'reviewed' ? 'human_review_needed' : 'draft_by_agent'
      if (targetPhase === 'simulated') draft.basis_digest = basisDigest(runDir)
    }, {
      // The transition and gates were decided on the snapshot read above; if the
      // run moved while this advance waited for the lock, applying the target
      // would overwrite the newer commit (even backwards).
      expect: fresh => fresh.phase === state.phase && fresh.revision === state.revision,
      staleMessage:
        `run moved while the advance was parked: expected ${state.phase}@${state.revision},`
        + ` found a newer state; rerun bsim advance --to ${target}`,
      appends: [
        checkAppend(runDir, `advance:${target}`, true, gates.length ? `gates ${gates.join('+')} PASS` : 'no gate'),
      ],
      ...(summary ? { entries: [summary] } : {}),
    })
    process.stdout.write(`${JSON.stringify(statusOf(next), null, 2)}\n`)
    return 0
  },
} satisfies CliCommand

/** CLI command for `bsim publish <runDir>`. */
export const publish = {
  usage: 'bsim publish <runDir>',
  positionalMax: 1,
  flags: {},
  run({ positional, flags }) {
    validateFlags(flags, publish.flags)
    const runDir = requireDir(positional[1])
    // A pack refusal is a publish refusal too: it must leave the same audit row
    // as every other refusal (BUG-774).
    try {
      assertAgentPack(runDir)
    } catch (error) {
      const message = errorMessageOf(error)
      appendCheckLog(runDir, 'publish', false, message)
      throw error
    }
    const current = readState(runDir)
    if (current.status === 'blocked' || current.status === 'superseded') {
      // Every publish refusal appends exactly one FAIL row without changing
      // status; `publishRun`'s own refusals do, this early branch did not (BUG-774).
      const message = `cannot publish a ${current.status} run`
      appendCheckLog(runDir, 'publish', false, message)
      throw new Error(message)
    }
    const state = publishRun(runDir)
    process.stdout.write(`${JSON.stringify(statusOf(state), null, 2)}\n`)
    return 0
  },
} satisfies CliCommand
