import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { validateFlags, type CliCommand } from '../args.ts'
import { packIdentity } from '../../../src/lib/pack-id.ts'
import { dshHomeRoots } from '../../../src/lib/paths.ts'
import type { SetupProfileEntry, SetupRecord } from '../../../src/lib/setup-record.ts'
import { asText, errorCodeOf, errorMessageOf } from '../../../src/lib/value.ts'
import {
  AGENT_TEAM_PROFILE_BUNDLE,
  DEFAULT_PORT,
  DEFAULT_PROFILE,
  currentPack,
  dshInvocation,
  dshVersion,
  inside,
  installedPackDir,
  profileDir,
  profileManifest,
  readJson,
  readSetup,
  resolveHome,
  resolveSetupProfile,
  setupPath,
  setupProfiles,
  skillRootCheck,
  type PackageManifestJson,
} from '../env.ts'
import { workspaceOfInput } from '../../../src/lib/workspace.ts'

type CheckLevel = 'error' | 'warning'
type DoctorAddFn = (id: string, ok: boolean, detail: string, level?: CheckLevel) => void

interface DoctorCheckEntry {
  readonly id: string
  readonly ok: boolean
  readonly detail: string
  readonly level: CheckLevel
}

interface DoctorDataRow {
  readonly id: string
  readonly path: string
  readonly exists: boolean
  readonly mode: string | null
  readonly owner: string
  readonly delete: string
}

function portFree(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = net.createServer()
    server.once('error', () => { resolve(false) })
    server.once('listening', () => { server.close(() => { resolve(true) }) })
    server.listen(port, '127.0.0.1')
  })
}

function statOf(file: string): fs.Stats | null {
  try {
    return fs.statSync(file)
  } catch (error) {
    const code = errorCodeOf(error)
    if (code === 'ENOENT' || code === 'ENOTDIR' || code === 'ELOOP' || code === 'EACCES') {
      return null
    }
    throw error
  }
}

/** The directory entry, not what it resolves to: a symlinked run set is broken. */
function lstatOf(file: string): fs.Stats | null {
  try {
    return fs.lstatSync(file)
  } catch (error) {
    const code = errorCodeOf(error)
    if (code === 'ENOENT' || code === 'ENOTDIR' || code === 'ELOOP' || code === 'EACCES') {
      return null
    }
    throw error
  }
}

/**
 * Resolve the doctor's workspace without collapsing a broken run set into a
 * workspace failure: the root can be fine while `runs` is a file or a symlink,
 * and the run-set check is what should report that.
 */
function resolveDoctorWorkspace(requestedWorkspace: unknown): {
  readonly workspace: string | null
  readonly runSet: string | null
  readonly error: string | null
} {
  if (!requestedWorkspace) return { workspace: null, runSet: null, error: null }
  if (typeof requestedWorkspace !== 'string') {
    return { workspace: null, runSet: null, error: 'workspace must be a path string' }
  }
  try {
    const resolved = workspaceOfInput(requestedWorkspace, 'argument')
    return { workspace: resolved.workspace, runSet: resolved.runSet, error: null }
  } catch (error) {
    const code = errorCodeOf(error)
    if (code !== 'runs-not-directory' && code !== 'symlink-runs') {
      return { workspace: null, runSet: null, error: errorMessageOf(error) }
    }
    try {
      const root = path.resolve(requestedWorkspace)
      if (fs.statSync(root).isDirectory()) {
        return { workspace: root, runSet: path.join(root, 'runs'), error: null }
      }
    } catch {
      /* fall through to the refusal */
    }
    return { workspace: null, runSet: null, error: errorMessageOf(error) }
  }
}

function isDirectory(file: string): boolean {
  const stat = statOf(file)
  return Boolean(stat?.isDirectory())
}

function isFile(file: string): boolean {
  const stat = statOf(file)
  return Boolean(stat?.isFile())
}

function modeOf(file: string): string | null {
  const stat = statOf(file)
  return stat ? `0o${(stat.mode & 0o777).toString(8)}` : null
}

function dataRow(id: string, file: string, owner: string, deletion: string): DoctorDataRow {
  return { id, path: file, exists: fs.existsSync(file), mode: modeOf(file), owner, delete: deletion }
}

function isWritableDir(dir: string): boolean {
  try {
    fs.accessSync(dir, fs.constants.W_OK | fs.constants.X_OK)
    return true
  } catch (error) {
    const code = errorCodeOf(error)
    if (code === 'ENOENT' || code === 'ENOTDIR' || code === 'EACCES' || code === 'EPERM' || code === 'EROFS') {
      return false
    }
    throw error
  }
}

function checkRunSetWritability(workspace: string, runSet: string, add: DoctorAddFn): void {
  const runsStat = lstatOf(runSet)
  if (runsStat && !runsStat.isDirectory()) {
    add('run-set', false, runsStat.isSymbolicLink()
      ? `${runSet} is a symlink; the run set must be a real directory inside the workspace`
      : `${runSet} is a file; bsim init cannot create the run set there; move it or choose another workspace`)
    return
  }
  if (runsStat?.isDirectory()) {
    const writable = isWritableDir(runSet)
    add('run-set', writable, writable ? runSet : `${runSet} is not writable; bsim init cannot write cases there`)
    return
  }
  const writable = isDirectory(workspace) && isWritableDir(workspace)
  add('run-set', writable, writable ? runSet : `${workspace} is not writable; bsim init cannot create ${runSet}`)
}

/** The setup-record rows: recorded home/profile must describe this home/profile. */
function setupRecordChecks({
  setup,
  setupError,
  home,
  profile,
  allProfiles,
  add,
}: {
  readonly setup: SetupRecord | null
  readonly setupError: string | null
  readonly home: string
  readonly profile: string
  readonly allProfiles: readonly SetupProfileEntry[]
  readonly add: DoctorAddFn
}): void {
  if (setupError) {
    add('setup-record', false, setupError, 'error')
    return
  }
  const sameTree = (left: string, right: string): boolean => {
    try {
      return fs.realpathSync(left) === fs.realpathSync(right)
    } catch {
      return path.resolve(left) === path.resolve(right)
    }
  }
  if (setup) {
    const sameHome = sameTree(setup.home, home)
    add('setup-home', sameHome, sameHome
      ? setup.home
      : `setup.json records ${setup.home}; rerun bsim setup for ${home}`)
    const sameProfile = setup.profile === profile
    add('setup-profile', sameProfile, sameProfile
      ? setup.profile
      : `setup.json records profile ${setup.profile}, selected ${profile}; rerun bsim setup`)
    if (setup.casesRoot !== undefined) {
      add(
        'setup-record',
        false,
        'the setup record still points at a legacy casesRoot; rerun bsim setup --workspace <project directory>',
      )
    }
  } else if (allProfiles.length === 0 && fs.existsSync(setupPath(home))) {
    add(
      'setup-record',
      false,
      `${setupPath(home)} holds no profile records; rerun bsim setup`,
      'error',
    )
  } else if (allProfiles.length > 0) {
    add(
      'setup-record',
      false,
      `no setup record for profile ${profile}; recorded: ${allProfiles.map(entry => entry.profile).join(', ')}; rerun bsim setup`,
      'warning',
    )
  }
}

function checkCredentialsStore(home: string, add: DoctorAddFn): void {
  const credFile = path.join(home, '.credentials.yaml')
  const credStat = lstatOf(credFile)
  if (!credStat) {
    add('credentials', true, 'absent (uses environment or inherits on first Web boot)')
    return
  }
  if (!credStat.isFile()) {
    add('credentials', false, `${credFile} must be a regular file (found ${credStat.isSymbolicLink() ? 'symlink' : 'non-regular entry'})`)
    return
  }
  const octal = `0o${(credStat.mode & 0o777).toString(8).padStart(3, '0')}`
  if (process.platform !== 'win32' && (credStat.mode & 0o077) !== 0) {
    add('credentials', false, `${credFile} has mode ${octal} (group/world accessible); run chmod 600 ${credFile}`)
    return
  }
  add('credentials', true, `${octal} (owner-only)`)
}

function localDepTarget(spec: unknown, baseDir: string): string | null {
  if (typeof spec !== 'string') return null
  if (spec.startsWith('file://')) {
    try {
      return fileURLToPath(spec)
    } catch (error) {
      const code = errorCodeOf(error)
      if (code === 'ERR_INVALID_URL' || code === 'ERR_INVALID_FILE_URL_PATH') return null
      throw error
    }
  }
  const prefix = spec.startsWith('file:') ? 'file:' : spec.startsWith('link:') ? 'link:' : null
  if (!prefix) return null
  const raw = spec.slice(prefix.length).trim()
  if (!raw) return null
  return path.isAbsolute(raw) ? raw : path.resolve(baseDir, raw)
}

function checkProfileSurface({
  home,
  profile,
  add,
}: {
  readonly home: string
  readonly profile: string
  readonly add: DoctorAddFn
}): { readonly dir: string } {
  const dir = profileDir(home, profile)
  let manifest: PackageManifestJson | null = null
  let manifestError: string | null = null
  try {
    manifest = profileManifest(home, profile)
  } catch (error) {
    manifestError = errorMessageOf(error)
  }
  add('profile', Boolean(manifest), manifest ? dir : `${dir} has no readable package.json${manifestError ? `: ${manifestError}` : ''}`)
  const rawBundles = manifest?.dsh?.profile?.bundles
  const bundles = Array.isArray(rawBundles) ? rawBundles : []
  if (manifest && !Array.isArray(rawBundles)) {
    add('profile-bundles', false, `${dir}/package.json has no dsh.profile.bundles array`)
  }
  const hasPack = bundles.includes('dsh-bizsim-pack')
  add('pack-selected', hasPack, hasPack ? 'dsh-bizsim-pack is in dsh.profile.bundles' : 'dsh-bizsim-pack is not selected')
  // A profile with the pack but no Web bundle starts headless: the panel never
  // mounts, and every other check here still passes.
  if (manifest) {
    const web = bundles.includes('@deepseek-ai/dsh-web-app')
    add('web-surface', web, web
      ? 'the profile selects @deepseek-ai/dsh-web-app'
      : 'the profile has no @deepseek-ai/dsh-web-app; bsim start cannot open the Web surface')
  }
  const deps = manifest?.dependencies
  const dependency = Boolean(deps && Object.hasOwn(deps, 'dsh-bizsim-pack'))
  add('pack-dependency', dependency, dependency ? 'dsh-bizsim-pack is a profile dependency' : 'dsh-bizsim-pack is not a profile dependency')
  if (dependency && deps) {
    const depSpec = deps['dsh-bizsim-pack']
    const sourceTarget = localDepTarget(depSpec, dir)
    if (sourceTarget !== null) {
      const exists = fs.existsSync(sourceTarget)
      add(
        'pack-source',
        exists,
        exists
          ? asText(depSpec)
          : `profile dependency ${asText(depSpec)} is missing on disk; if upgrading, run \`dsh plugin --profile ${profile} remove dsh-bizsim-pack\` before adding the new tarball`,
        'warning',
      )
    }
  }
  // Every preset points skill-filesystem at
  // <profile>/node_modules/dsh-bizsim-pack/presets/<role>/skills/. The host
  // only warns when that directory is empty, so a broken install still mounts
  // the preset and starts a session with no procedures. Say it here instead.
  if (manifest && hasPack) {
    const root = skillRootCheck(dir)
    add('skill-root', root.ok, root.detail)
  }
  const both = hasPack && bundles.includes(AGENT_TEAM_PROFILE_BUNDLE)
  add('one-of-two', !both, both
    ? 'dsh-bizsim-pack and @deepseek-ai/dsh-experimental-agent-team-profile are both selected; pick one'
    : 'no duplicate Agent Teams layer')
  return { dir }
}

/**
 * The installed pack must carry every patch its manifest declares.
 *
 * `dsh plugin add` copies the tarball; if a preset patch or `cordis.patch.yml`
 * was omitted by a bad build, the profile still starts and the row or preset
 * just never composes. Name the missing file instead of leaving that silent.
 */
export function bundlePatchProblems(installed: string, manifest: PackageManifestJson): string[] {
  const raw = manifest.dsh?.bundle?.patch
  const patches = Array.isArray(raw) ? raw.filter((entry): entry is string => typeof entry === 'string') : []
  if (patches.length === 0) {
    return ['installed pack declares no dsh.bundle.patch; its presets and host row will not compose']
  }
  const missing = patches.filter(entry => !isFile(path.join(installed, entry.replace(/^\.\//, ''))))
  return missing.length === 0 ? [] : [`installed pack is missing bundle patch files: ${missing.join(', ')}`]
}

function checkInstalledPack({
  home,
  profile,
  dir,
  setup,
  add,
}: {
  readonly home: string
  readonly profile: string
  readonly dir: string
  readonly setup: SetupRecord | null
  readonly add: DoctorAddFn
}): { readonly installed: string; readonly installedVersion: string | null } {
  const installed = installedPackDir(home, profile)
  const installedManifest = path.join(installed, 'package.json')
  let installedVersion: string | null = null
  if (fs.existsSync(installedManifest)) {
    try {
      const parsed = readJson(installedManifest)
      installedVersion = typeof parsed.version === 'string' ? parsed.version : asText(parsed.version)
      const installedIdentity = packIdentity(installed)
      add('pack-installed', true, installedVersion)
      const patchProblems = bundlePatchProblems(installed, parsed)
      const patchCount = Array.isArray(parsed.dsh?.bundle?.patch) ? parsed.dsh.bundle.patch.length : 0
      // A pack that declares patches but is missing one is broken (error); a
      // manifest with no declaration is suspicious but may be a minimal install,
      // so it warns instead of failing the whole deployment check.
      add(
        'bundle-patches',
        patchProblems.length === 0,
        patchProblems.length === 0 ? `${patchCount} bundle patch files present` : patchProblems.join('; '),
        patchCount === 0 ? 'warning' : 'error',
      )
      const current = currentPack().identity
      if (installedVersion !== current.version) {
        add('pack-version', false, `profile has ${installedVersion}, this bsim is ${current.version}`, 'warning')
      } else {
        add('pack-version', true, `matches this bsim (${current.version})`)
      }
      if (setup?.pack) {
        const recorded = `${setup.pack.name}@${setup.pack.version}`
        const sameVersion = setup.pack.name === 'dsh-bizsim-pack' && setup.pack.version === installedVersion
        add(
          'setup-pack',
          sameVersion,
          sameVersion
            ? `setup.json records ${recorded}`
            : `setup.json records ${recorded}, installed ${installedVersion}; rerun bsim setup`,
          'warning',
        )
        const sameDigest = setup.pack.digest === installedIdentity.digest
        // A version-changing upgrade is normal: the record is stale, not broken.
        // A same-version digest change is a tampered or mixed install.
        add(
          'setup-pack-digest',
          sameDigest,
          sameDigest
            ? installedIdentity.digest
            : `setup.json records ${setup.pack.digest}, installed ${installedIdentity.digest}; rerun bsim setup or reinstall the recorded pack`,
          sameVersion ? 'error' : 'warning',
        )
      }
    } catch (error) {
      add('pack-installed', false, `${installedManifest} is unreadable: ${errorMessageOf(error)}`)
    }
  } else {
    add('pack-installed', false, `${installedManifest} missing; reinstall the pack`)
  }
  const cli = path.join(dir, 'node_modules', 'dsh-bizsim-pack', 'scripts', 'bsim', 'cli.mjs')
  add('pack-cli', isFile(cli), cli)
  return { installed, installedVersion }
}

function checkDoctorWorkspace({
  flags,
  setup,
  home,
  profile,
  add,
}: {
  readonly flags: Readonly<Record<string, unknown>>
  readonly setup: SetupRecord | null
  readonly home: string
  readonly profile: string
  readonly add: DoctorAddFn
}): { readonly workspace: string | null; readonly runSet: string | null } {
  const envWorkspace = (process.env.BSIM_WORKSPACE || '').trim()
  const requestedWorkspace = flags.workspace !== undefined
    ? flags.workspace
    : (envWorkspace !== '' ? envWorkspace : (setup?.workspace?.path ?? null))
  // One resolver decides what a workspace input is: a run set passed here used
  // to read as `<input>/runs` and pass as a directory that does not exist.
  const { workspace, runSet, error: workspaceError } = resolveDoctorWorkspace(requestedWorkspace)
  if ((process.env.BSIM_CASES || '').trim() !== '') {
    add('BSIM_CASES', false, 'BSIM_CASES was removed in 0.3.0; pass --workspace <project directory>')
  }
  if (workspaceError) {
    add('workspace', false, workspaceError)
    return { workspace, runSet }
  }
  if (!workspace || !runSet) {
    // A no-workspace setup is a valid deployment (deployment spec): the printed
    // doctor command must not fail on the absence it recorded.
    if (setup && flags.workspace === undefined && envWorkspace === '') {
      add('workspace', false, 'no workspace recorded; pass --workspace <dir> to check one', 'warning')
    } else {
      add('workspace', false, 'no workspace; pass --workspace <dir> or rerun bsim setup --workspace <dir>')
    }
    return { workspace, runSet }
  }
  add('workspace', isDirectory(workspace), workspace)
  checkRunSetWritability(workspace, runSet, add)
  const forbidden: ReadonlyArray<readonly [string, string]> = [
    ['pack', currentPack().root],
    ['profile', profileDir(home, profile)],
    ['profiles tree', path.join(home, 'profiles')],
    ['session state', path.join(home, 'sessions')],
    ['workspace documents', path.join(home, 'workspace-documents')],
    ['deployment metadata', path.join(home, 'bizsim')],
  ]
  for (const [label, guarded] of forbidden) {
    if (inside(guarded, workspace)) {
      add('workspace-boundary', false, `${workspace} is inside the ${label}; choose a project directory outside it`)
      break
    }
  }
  if (inside(workspace, home)) add('workspace-boundary', false, `home ${home} is inside the workspace ${workspace}`)
  const homes = [...new Set([home, ...dshHomeRoots()])]
  for (const dshHome of homes) {
    if (!inside(dshHome, workspace)) continue
    add(
      'workspace-in-home',
      false,
      `${workspace} is inside the DSH home; deleting or reinstalling the home deletes the runs; move it outside ${dshHome}`,
    )
    break
  }
  return { workspace, runSet }
}

function buildDoctorDataRows({
  home,
  profile,
  dir,
  installed,
  workspace,
  runSet,
}: {
  readonly home: string
  readonly profile: string
  readonly dir: string
  readonly installed: string
  readonly workspace: string | null
  readonly runSet: string | null
}): DoctorDataRow[] {
  return [
    dataRow('home', home, 'DSH home', 'deleting it removes sessions, profiles, and the setup record; cases outside it survive'),
    dataRow(
      'credentials',
      path.join(home, '.credentials.yaml'),
      'DSH local credential store (0600 owner-only; inherited refs)',
      'manage via DSH Settings or rm manually; bsim never deletes credentials',
    ),
    dataRow(
      'setup-record',
      setupPath(home),
      'bsim deployment metadata',
      `bsim clean --home ${home} --profile ${profile} --yes`,
    ),
    ...(workspace && runSet
      ? [
        dataRow(
          'workspace',
          workspace,
          'your project; the product creates only runs/',
          'delete nothing here; remove runs/ yourself if you want the space back',
        ),
        dataRow('run-set', runSet, 'product data inside your project', 'delete one run directory manually; bsim never deletes a run'),
      ]
      : []),
    dataRow('sessions', path.join(home, 'sessions'), 'DSH session logs', 'do not delete from bsim; DSH has no session delete API'),
    dataRow('profile', dir, 'DSH profile', `dsh plugin --profile ${profile} remove dsh-bizsim-pack; the profile stays`),
    dataRow('profile-patch', path.join(dir, 'cordis.patch.yml'), 'DSH config; the user owns this file', 'edit the profile patch; the product writes no rows'),
    dataRow('pack', installed, 'installed package', `dsh plugin --profile ${profile} remove dsh-bizsim-pack`),
    dataRow('cli', path.join(installed, 'scripts', 'bsim', 'cli.mjs'), 'data CLI inside the pack', 'remove the pack from the profile'),
  ]
}

async function checkDoctorPort({
  flags,
  setup,
  add,
}: {
  readonly flags: Readonly<Record<string, unknown>>
  readonly setup: SetupRecord | null
  readonly add: DoctorAddFn
}): Promise<number | null> {
  if (flags['no-port'] === true) {
    add('port', true, 'skipped by --no-port')
    return null
  }
  const raw = flags.port === undefined ? (setup?.port ?? DEFAULT_PORT) : flags.port
  const port = typeof raw === 'number' ? raw : Number(raw)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    add('port', false, `${asText(raw)} is not a TCP port (1-65535)`)
    return null
  }
  const free = await portFree(port)
  add('port', free, `${port}${free ? ' is free' : ' is in use'}`)
  return port
}

function renderDoctorOutput({
  flags,
  home,
  profile,
  installedVersion,
  runSet,
  checkedPort,
  checks,
  dataRows,
  errors,
  warnings,
}: {
  readonly flags: Readonly<Record<string, unknown>>
  readonly home: string
  readonly profile: string
  readonly installedVersion: string | null
  readonly runSet: string | null
  readonly checkedPort: number | null
  readonly checks: readonly DoctorCheckEntry[]
  readonly dataRows: readonly DoctorDataRow[] | null
  readonly errors: readonly DoctorCheckEntry[]
  readonly warnings: readonly DoctorCheckEntry[]
}): void {
  if (flags.json === true) {
    const payload: {
      readonly home: string
      readonly profile: string
      readonly pack: string | null
      readonly runSet: string | null
      readonly port: number | null
      readonly checks: readonly DoctorCheckEntry[]
      readonly ok: boolean
      data?: readonly DoctorDataRow[]
    } = { home, profile, pack: installedVersion, runSet, port: checkedPort, checks, ok: errors.length === 0 }
    if (dataRows) payload.data = dataRows
    process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`)
    return
  }
  for (const check of checks) {
    const mark = check.ok ? 'PASS' : check.level === 'warning' ? 'WARN' : 'FAIL'
    process.stdout.write(`${mark} ${check.id}: ${check.detail}\n`)
  }
  if (dataRows) {
    process.stdout.write('\ndata:\n')
    for (const row of dataRows) {
      const state = row.exists ? `exists${row.mode ? ` ${row.mode}` : ''}` : 'missing'
      process.stdout.write(`  ${row.id}: ${row.path} (${state}) — ${row.owner}\n    delete: ${row.delete}\n`)
    }
    process.stdout.write('\n')
  }
  process.stdout.write(`doctor: ${errors.length === 0 ? 'PASS' : 'FAIL'}${warnings.length ? ` (${warnings.length} warning(s))` : ''}\n`)
}

/** CLI command for `bsim doctor ...`. */
export const doctor = {
  usage: 'bsim doctor [--home <dir>] [--profile <name>] [--workspace <dir>] [--port <n>] [--dsh <path>] [--no-port] [--json] [--data]',
  positionalMax: 0,
  flags: {
    home: { type: 'string' },
    profile: { type: 'string' },
    workspace: { type: 'string', role: 'workspace' },
    port: { type: 'string', allowNumber: true },
    dsh: { type: 'string' },
    'no-port': { type: 'boolean' },
    json: { type: 'boolean' },
    data: { type: 'boolean' },
  },
  async run({ flags }) {
    validateFlags(flags, doctor.flags)
    const home = resolveHome(flags)
    let setup: SetupRecord | null = null
    let allProfiles: SetupProfileEntry[] = []
    let setupError: string | null = null
    const requestedProfile = typeof flags.profile === 'string' ? flags.profile : undefined
    let profile = requestedProfile ?? DEFAULT_PROFILE
    try {
      setup = readSetup(home, requestedProfile)
      profile = requestedProfile ?? setup?.profile ?? resolveSetupProfile(home, null)
      allProfiles = setupProfiles(home)
    } catch (error) {
      setupError = errorMessageOf(error)
    }
    const checks: DoctorCheckEntry[] = []
    const add: DoctorAddFn = (id, ok, detail, level = 'error') => {
      checks.push({ id, ok, detail, level })
    }

    add('home', isDirectory(home), home)
    checkCredentialsStore(home, add)
    // The setup record names the dsh this installation was made with; using it
    // keeps a custom (non-PATH) host diagnosable. A node-run host is rebuilt from
    // its script (an `--dsh` naming `node` would probe Node itself).
    const givenDsh = typeof flags.dsh === 'string' && flags.dsh !== '' ? flags.dsh : undefined
    const recordedArg = setup?.dshArgs?.find((entry): entry is string => typeof entry === 'string')
    const recordedDsh = recordedArg ?? (typeof setup?.dsh === 'string' && setup.dsh !== '' ? setup.dsh : undefined)
    const invocation = dshInvocation({ ...flags, dsh: givenDsh ?? recordedDsh })
    const version = dshVersion(invocation)
    add('dsh', Boolean(version), version ?? `${invocation.file} --version failed; install DSH or pass --dsh`)

    setupRecordChecks({ setup, setupError, home, profile, allProfiles, add })
    const { dir } = checkProfileSurface({ home, profile, add })
    const { installed, installedVersion } = checkInstalledPack({ home, profile, dir, setup, add })
    const { workspace, runSet } = checkDoctorWorkspace({ flags, setup, home, profile, add })
    const dataRows = flags.data === true
      ? buildDoctorDataRows({ home, profile, dir, installed, workspace, runSet })
      : null
    const checkedPort = await checkDoctorPort({ flags, setup, add })

    const errors = checks.filter(check => !check.ok && check.level === 'error')
    const warnings = checks.filter(check => !check.ok && check.level === 'warning')
    renderDoctorOutput({ flags, home, profile, installedVersion, runSet, checkedPort, checks, dataRows, errors, warnings })
    return errors.length === 0 ? 0 : 1
  },
} satisfies CliCommand
