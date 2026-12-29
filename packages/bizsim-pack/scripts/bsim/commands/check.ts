import path from 'node:path'
import { requireDir, validateFlags, type CliCommand } from '../args.ts'
import { GATES, runGate } from '../../../src/lib/check.ts'
import { deriveGateHints, formatGateHint } from '../../../src/lib/gate-hints.ts'
import { appendCheckLog } from '../../../src/lib/ledger.ts'
import { caseFiles, readJsonObject } from '../../../src/lib/read.ts'
import { withGuardedCaseLock, withLock } from '../../../src/lib/state.ts'
import { errorMessageOf, isRecord } from '../../../src/lib/value.ts'
import { assertAgentPack } from '../../../src/lib/gates/agent-pack.ts'
import { BIZSIM_ERROR_CODES } from '../../../src/shared/contracts.ts'

/** CLI command for `bsim check <runDir> --gate <gate> [--json]`. */
export const check = {
  usage: `bsim check <runDir> --gate <${GATES.join('|')}> [--json]`,
  positionalMax: 1,
  flags: {
    gate: { type: 'string', missingMessage: `missing --gate; one of ${GATES.join(', ')}` },
    json: { type: 'boolean' },
  },
  run({ positional, flags }) {
    validateFlags(flags, check.flags)
    const runDir = requireDir(positional[1])
    const gate = flags.gate
    if (typeof gate !== 'string' || gate === '') {
      throw new Error(`missing --gate; one of ${GATES.join(', ')}`)
    }
    const asJson = flags.json === true
    // A failing check appends an audit row, so the command is a case writer.
    // Refuse a same-schema agent-pack mismatch before evaluating or writing.
    // The pack gate itself is the diagnostic that names the mismatch (and a
    // path with no state is not a bundle): both keep their plain gate result.
    if (gate !== 'pack' && caseFiles(runDir).exists('state.json')) assertAgentPack(runDir)
    const result = runGate(runDir, gate)
    const parts = (result.parts ?? []).map(part => ({
      name: part.name,
      ok: part.ok,
      errors: [...part.errors],
    }))
    if (result.legacy === true) {
      if (asJson) {
        process.stdout.write(`${JSON.stringify({
          gate: result.gate,
          ok: true,
          legacy: true,
          code: null,
          errors: [],
          note: result.note ?? null,
          digest: result.digest ?? null,
          parts: [],
        }, null, 2)}\n`)
      } else {
        process.stdout.write(`LEGACY ${gate} (${result.note ?? ''})\n`)
      }
      return 0
    }
    if (result.ok) {
      const skippedList = Array.isArray(result.legacy) && result.legacy.length ? result.legacy : null
      if (asJson) {
        process.stdout.write(`${JSON.stringify({
          gate: result.gate,
          ok: true,
          code: null,
          errors: [],
          note: result.note ?? null,
          digest: result.digest ?? null,
          parts,
          ...(skippedList ? { legacy: skippedList } : {}),
        }, null, 2)}\n`)
      } else {
        const skipped = skippedList ? ` (legacy: ${skippedList.join(',')})` : ''
        process.stdout.write(result.note ? `PASS ${gate} (${result.note})\n` : `PASS ${gate}${skipped}\n`)
      }
      return 0
    }
    const stateRes = readJsonObject(runDir, 'state.json')
    const rawSim = stateRes.ok && isRecord(stateRes.value.simulation) ? stateRes.value.simulation : null
    const methodId = rawSim && typeof rawSim.method === 'string' && rawSim.method.trim() ? rawSim.method.trim() : undefined
    if (asJson) {
      process.stdout.write(`${JSON.stringify({
        gate: result.gate,
        ok: false,
        code: BIZSIM_ERROR_CODES.GATE_FAILED,
        errors: [...result.errors],
        note: result.note ?? null,
        digest: result.digest ?? null,
        parts,
        hints: deriveGateHints(result.gate, result.errors, result.parts ?? [], { methodId }),
      }, null, 2)}\n`)
    } else {
      process.stdout.write(`FAIL ${gate}\n`)
      for (const error of result.errors) process.stdout.write(`  - ${error}\n`)
      const hints = deriveGateHints(result.gate, result.errors, result.parts ?? [], { methodId })
      if (hints.length > 0) {
        process.stdout.write('  hints:\n')
        for (const hint of hints) process.stdout.write(`  - ${formatGateHint(hint)}\n`)
      }
    }
    // A failed inspection is a symptom the bundle must remember; a pass adds
    // nothing that advance will not re-evaluate. Never writes state. A typo
    // path is not a bundle: do not create <missing>/logs/ just to audit it.
    try {
      if (caseFiles(runDir).exists('state.json')) {
        const writeAudit = (): void => {
          appendCheckLog(runDir, `check:${gate}`, false, result.errors.join('; '))
        }
        // `--gate pack` diagnoses mismatches/unsupported schemas, so its FAIL row must still record.
        if (gate === 'pack') withLock(runDir, writeAudit)
        else withGuardedCaseLock(runDir, writeAudit)
        process.stderr.write(`bsim: audit row check:${gate} written to ${path.join(runDir, 'logs/checks.md')}\n`)
      }
    } catch (error) {
      process.stderr.write(`bsim: could not append the check audit row: ${errorMessageOf(error)}\n`)
    }
    return 1
  },
} satisfies CliCommand
