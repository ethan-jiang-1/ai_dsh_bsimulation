import { spawn } from 'node:child_process'
import { optionalText, validateFlags, type CliCommand } from '../args.ts'
import {
  DEFAULT_PORT,
  DEFAULT_PROFILE,
  agentTeamOwnerConflict,
  currentPack,
  dshInvocation,
  expandHome,
  profileBundles,
  readSetup,
  resolveHome,
  resolveSetupProfile,
  setupProfiles,
} from '../env.ts'
import { assertWorkspace } from '../workspace.ts'
import { errorMessageOf } from '../../../src/lib/value.ts'

function resolveStartWorkspace({
  explicit,
  envWorkspace,
  recordPath,
  home,
}: {
  readonly explicit?: unknown
  readonly envWorkspace?: string | undefined
  readonly recordPath?: string | undefined
  readonly home: string
}): string | null {
  const bounds = { packRoot: currentPack().root, home }
  if (explicit !== undefined) {
    if (typeof explicit !== 'string' || explicit.trim() === '') {
      throw new Error('missing --workspace <dir>')
    }
    return assertWorkspace(expandHome(explicit.trim()), bounds)
  }
  const candidates: string[] = []
  if (typeof envWorkspace === 'string' && envWorkspace.trim() !== '') {
    candidates.push(envWorkspace.trim())
  }
  if (typeof recordPath === 'string' && recordPath.trim() !== '') {
    candidates.push(recordPath.trim())
  }
  for (const candidate of candidates) {
    try {
      return assertWorkspace(expandHome(candidate), bounds)
    } catch (error) {
      process.stderr.write(`bsim: ${errorMessageOf(error)}\n`)
    }
  }
  return null
}

/** CLI command for `bsim start [--workspace <dir>] [--home <dir>] [--profile <name>] [--port <n>] [--dsh <path>] [--dry-run]`. */
export const start = {
  usage: 'bsim start [--workspace <dir>] [--home <dir>] [--profile <name>] [--port <n>] [--dsh <path>] [--dry-run]',
  positionalMax: 0,
  flags: {
    workspace: { type: 'string', role: 'workspace' },
    home: { type: 'string' },
    profile: { type: 'string' },
    port: { type: 'string', allowNumber: true, missingMessage: '--port must be a TCP port' },
    dsh: { type: 'string' },
    'dry-run': { type: 'boolean' },
  },
  run({ flags }) {
    validateFlags(flags, start.flags)
    if ((process.env.BSIM_CASES || '').trim() !== '') {
      throw new Error('BSIM_CASES was removed in 0.3.0; pass --workspace <project directory>')
    }
    const home = resolveHome(flags)
    const requestedProfile = flags.profile !== undefined ? optionalText(flags, 'profile', '') : null
    const setup = readSetup(home, requestedProfile)
    if (!requestedProfile && !setup) {
      const recorded = setupProfiles(home)
      if (recorded.length > 1) {
        throw new Error(`multiple setup records (${recorded.map(entry => entry.profile).join(', ')}); pass --profile <name>`)
      }
    }
    const profile = requestedProfile || setup?.profile || resolveSetupProfile(home, null) || DEFAULT_PROFILE
    const rawPort = flags.port !== undefined ? flags.port : (setup?.port ?? DEFAULT_PORT)
    const port = typeof rawPort === 'number' ? rawPort : Number(rawPort)
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('--port must be a TCP port')

    const workspace = resolveStartWorkspace({
      explicit: flags.workspace,
      envWorkspace: process.env.BSIM_WORKSPACE,
      recordPath: setup?.workspace?.path,
      home,
    })
    // Refuse to launch a profile that carries both owners of the Agent Teams
    // rows. `doctor` and `setup` already say this, but a user who installed the
    // two bundles from the Plugins page never runs either before starting.
    if (agentTeamOwnerConflict(profileBundles(home, profile))) {
      throw new Error(
        `profile ${profile} selects both dsh-bizsim-pack and @deepseek-ai/dsh-experimental-agent-team-profile;`
        + ' remove one bundle before starting, or run bsim doctor',
      )
    }
    const givenDsh = typeof flags.dsh === 'string' && flags.dsh !== '' ? flags.dsh : undefined
    const recordedArg = setup?.dshArgs?.find((entry): entry is string => typeof entry === 'string')
    const recordedDsh = recordedArg ?? (typeof setup?.dsh === 'string' && setup.dsh !== '' ? setup.dsh : undefined)
    const invocation = dshInvocation({ ...flags, dsh: givenDsh ?? recordedDsh })
    const args = [...invocation.args, '--profile', profile, '--port', String(port), '--no-open']
    // The selected home must reach the child; otherwise dsh falls back to the
    // ambient/global home and boots a profile that the user did not select.
    // Scrub ambient BSIM_WORKSPACE/BSIM_HOME so a refused/unset workspace or
    // mismatched home never leaks into the booted host.
    const env: NodeJS.ProcessEnv = { ...process.env, DSH_HOME: home }
    delete env.BSIM_WORKSPACE
    delete env.BSIM_HOME
    if (workspace) env.BSIM_WORKSPACE = workspace
    if (flags['dry-run'] === true) {
      process.stdout.write(`${JSON.stringify({ file: invocation.file, args, home, workspace, profile, port }, null, 2)}\n`)
      return 0
    }
    const child = spawn(invocation.file, args, { stdio: 'inherit', env })
    const signals: ReadonlyArray<'SIGINT' | 'SIGTERM'> = ['SIGINT', 'SIGTERM']
    for (const signal of signals) {
      process.on(signal, () => {
        try {
          child.kill(signal)
        } catch {
          /* the child may have exited already */
        }
      })
    }
    child.on('exit', (code, signal) => {
      process.exitCode = signal ? 128 : (code ?? 0)
    })
    return new Promise((resolve) => {
      child.on('error', (error) => {
        process.stderr.write(`bsim: start failed: ${errorMessageOf(error)}\n`)
        process.exitCode = 1
        resolve(1)
      })
      child.on('close', (code, signal) => { resolve(signal ? 128 : (code ?? 0)) })
    })
  },
} satisfies CliCommand
