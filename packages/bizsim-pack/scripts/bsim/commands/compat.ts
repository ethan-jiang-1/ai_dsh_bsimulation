import { requireDir, statusOf, validateFlags, type CliCommand } from '../args.ts'
import { describeSchemaRange, isSupportedSchema } from '../../../src/lib/compat.ts'
import { checkAppend } from '../../../src/lib/ledger.ts'
import { compareAgentPack, packIdentity } from '../../../src/lib/pack-id.ts'
import { mutateStateWithAudit, nowIso, readState, withLock } from '../../../src/lib/state.ts'

/**
 * Record an explicit acceptance of the running pack for one case. This is the
 * only escape from a same-schema digest mismatch; the case name, version, and
 * previous identity stay in the record.
 */
export const acceptPack = {
  usage: 'bsim accept-pack <runDir>',
  positionalMax: 1,
  flags: {},
  run({ positional, flags }) {
    validateFlags(flags, acceptPack.flags)
    const runDir = requireDir(positional[1])
    const current = packIdentity()
    const next = withLock(runDir, () => {
      const state = readState(runDir)
      if (!isSupportedSchema(state.run_schema_version)) {
        throw new Error(`case schema v${String(state.run_schema_version)} is outside this pack's supported range ${describeSchemaRange()}`)
      }
      const comparison = compareAgentPack(state.agent_pack, current, state.pack_accept)
      if (comparison.status === 'match') {
        throw new Error(`case already matches ${current.name}@${current.version} (${current.digest.slice(0, 12)}); nothing to accept`)
      }
      if (comparison.status === 'accepted') {
        throw new Error(`case already accepted ${current.name}@${current.version} (${current.digest.slice(0, 12)}); nothing to accept`)
      }
      const at = nowIso()
      const updated = mutateStateWithAudit(runDir, (draft) => {
        draft.pack_accept = {
          digest: current.digest,
          behavior_digest: current.behaviorDigest,
          assets_digest: current.assetsDigest,
          version: current.version,
          schema: state.run_schema_version ?? null,
          at,
          previous_digest: state.pack_accept?.digest ?? state.agent_pack?.digest ?? null,
          previous_version: state.pack_accept?.version ?? state.agent_pack?.version ?? null,
        }
      }, {
        // The acceptance and the row that records it are one fact: a retry is
        // refused as already accepted, so a lost row can never be added (BUG-789).
        appends: [checkAppend(
          runDir,
          'accept-pack',
          true,
          `accepted ${current.name}@${current.version} (${current.digest.slice(0, 12)}); previous ${state.agent_pack?.version ?? 'unpinned'}`,
        )],
      })
      return updated
    })
    process.stdout.write(`${JSON.stringify(statusOf(next), null, 2)}\n`)
    return 0
  },
} satisfies CliCommand
