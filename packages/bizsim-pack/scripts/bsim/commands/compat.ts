import { requireDir, statusOf, validateFlags, type CliCommand } from '../args.ts'
import { acceptPackForRun } from '../../../src/lib/pack-accept.ts'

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
    const next = acceptPackForRun(requireDir(positional[1]))
    process.stdout.write(`${JSON.stringify(statusOf(next), null, 2)}\n`)
    return 0
  },
} satisfies CliCommand
