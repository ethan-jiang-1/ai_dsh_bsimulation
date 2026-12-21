/**
 * Credential inheritance for a fresh DSH environment.
 *
 * A new harness home is a new environment: an isolated `DSH_HOME`, a
 * validation home, a probe home. Its credential store starts empty, and
 * `@deepseek-ai/dsh-credentials-local` resolves only inside the current home
 * (its managed document, the launch environment, the project `.env`, the home
 * `.env`). The parent environment's managed document is never materialized into
 * `process.env` — that is deliberate — so a fresh home cannot reach a key the
 * user already configured, and DSH's Web client answers "is any provider
 * reachable?" with no: it renders the "Add API key" onboarding step for a
 * business user who has no idea which provider key to type.
 *
 * This module closes that gap at boot: references the current store does not
 * resolve are read from the user's default home's store and written once,
 * through the seam (`ctx.credentials.set`), into the current home. It is a
 * one-way copy — the source is only read — and it is the mechanism behind the
 * allowance `docs/engineering/dev-environment.md` records ("bootstrap reads of a
 * credential are a one-way copy into the dev home, never a write back").
 *
 * Rules, each a boundary a repair must keep:
 *
 * - missing only: a reference that already resolves anywhere (store, launch
 *   environment, either `.env`) wins, so an explicit `DEEPSEEK_API_KEY=… dsh`
 *   is never displaced by a copied value;
 * - references only: sign-in `records` (account grants, OAuth tokens) stay in
 *   the environment that issued them;
 * - the source document is parsed by the host's own credential provider, not by
 *   a parser here, so quoted and block scalars arrive exactly as DSH wrote them;
 *   this module only proposes candidate names from the `refs:` section;
 * - values never reach a log line, an error message, or the return value; only
 *   reference names and a symbolic source label do;
 * - any failure (a missing source, a store readable beyond its owner, a refused
 *   write, a host without the seam) leaves the boot alone.
 *
 * `BSIM_INHERIT_CREDENTIALS=0` turns it off; `BSIM_CREDENTIALS_HOME=<home>` names
 * another source home; the profile-patch config `credentials: { inherit, home,
 * sourceHome }` has the final word.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expandHome } from '../lib/setup-record.ts'
import { asText, errorMessageOf, isRecord } from '../lib/value.ts'
import { resolveHostHomeAndProfile } from './default-workspace.ts'
import { logHost, type HostLoggerContext } from './trace-log.ts'

/** Credentials document name inside a harness home (`credentials-local`). */
const CREDENTIALS_FILE = '.credentials.yaml'

/** The default harness home directory under the OS home. */
const DEFAULT_HOME = '.dsh'

/** Spellings that switch inheritance off. */
const OFF = /^(?:0|false|no|off)$/i

export interface HostCredentialsContext extends HostLoggerContext {
  readonly inject?: ((services: readonly string[], callback: (child: HostCredentialsContext) => unknown) => unknown) | undefined
}

export interface InheritCredentialsOptions {
  readonly enabled?: boolean | undefined
  readonly inherit?: boolean | undefined
  readonly home?: string | undefined
  readonly sourceHome?: string | undefined
  readonly env?: Readonly<Record<string, string | undefined>> | undefined
  readonly homedir?: string | undefined
}

export interface InheritCredentialsResult {
  readonly copied: string[]
  readonly reason: string
}

interface CredentialSeamLike {
  readonly describe?: ((name: string) => Promise<unknown>) | undefined
  readonly resolve?: ((name: string) => Promise<unknown>) | undefined
  readonly set?: ((name: string, value: string) => Promise<unknown>) | undefined
}

interface DetachedStoreLike {
  readonly plugin: (provider: unknown, opts: { readonly path: string; readonly watch: boolean }) => Promise<unknown>
  readonly credentials?: CredentialSeamLike | undefined
  readonly fiber?: {
    readonly dispose?: (() => Promise<unknown>) | undefined
  } | undefined
}

type StoreConstructor = new () => DetachedStoreLike

function isNonObjectCtor(value: unknown): value is StoreConstructor {
  return typeof value === 'function' && value !== Object
}

/**
 * Candidate reference names from the `refs:` section of a credentials document.
 *
 * Names only, never values: a name this misses is a reference not inherited,
 * and a name it invents resolves to nothing in the provider, so the scan can
 * never corrupt a value. Top-level keys are at column 0 and a `refs:` entry at
 * the indentation of its first entry (two spaces in the usual document, but any
 * legal YAML indentation is accepted); a block-scalar body is indented deeper
 * than its key, so it cannot match the entry pattern.
 */
export function refsSectionNames(text: unknown): string[] {
  const names = new Set<string>()
  let inRefs = false
  let refsIndent: number | null = null
  for (const line of asText(text).split('\n')) {
    if (/^[A-Za-z"']/.test(line)) {
      inRefs = /^["']?refs["']?:\s*(?:#.*)?$/.test(line)
      refsIndent = null
      continue
    }
    if (!inRefs) continue
    if (/^\s*(?:#.*)?$/.test(line)) continue
    const indent = /^ */.exec(line)?.[0].length ?? 0
    if (refsIndent === null) refsIndent = indent
    if (indent !== refsIndent) continue
    // A hand-written store may quote the key (escaped quotes included); the host
    // provider resolves both forms, so the candidate name is the unquoted scalar.
    const match = /^(?:"((?:[^"\\]|\\.)+)"|'((?:[^']|'')+)'|([A-Za-z_][A-Za-z0-9_]*)):/.exec(line.slice(refsIndent))
    if (match) {
      const name = match[1] !== undefined
        ? match[1].replace(/\\(["\\])/g, '$1')
        : match[2] !== undefined
          ? match[2].replace(/''/g, "'")
          : (match[3] ?? '')
      names.add(name)
    }
  }
  return [...names]
}

/** Whether two paths name the same file, tolerating a file that does not exist yet. */
function sameFile(left: string, right: string): boolean {
  try {
    return fs.realpathSync(left) === fs.realpathSync(right)
  } catch {
    return path.resolve(left) === path.resolve(right)
  }
}

/** The symbolic source label a log line may carry: `~/.dsh`, else the env name. */
function sourceLabel(sourceHome: string, homedir: string): string {
  return path.resolve(sourceHome) === path.resolve(path.join(homedir, DEFAULT_HOME))
    ? '~/.dsh'
    : '$BSIM_CREDENTIALS_HOME'
}

/**
 * Resolve the source document through the host's own provider.
 *
 * The provider class is the one already serving this host, mounted on a
 * detached context over the source file with the watcher off. Reusing it keeps
 * the read honest (document version, owner-only permissions, YAML semantics)
 * without adding a parser or a dependency, and the detached instance can never
 * publish into the live tree.
 */
async function readSourceValues(
  ctx: HostCredentialsContext | null | undefined,
  sourceFile: string,
  names: readonly string[],
): Promise<Map<string, string>> {
  const rawCtxCtor: unknown = ctx?.constructor
  const liveCreds = typeof ctx?.get === 'function' ? ctx.get('credentials') : null
  const rawProviderCtor: unknown = isRecord(liveCreds) ? liveCreds.constructor : undefined
  if (!isNonObjectCtor(rawCtxCtor) || !isNonObjectCtor(rawProviderCtor)) {
    throw new Error('host credential provider constructor is unavailable')
  }
  const store = new rawCtxCtor()
  try {
    await store.plugin(rawProviderCtor, { path: sourceFile, watch: false })
    const creds = store.credentials
    if (typeof creds?.describe !== 'function' || typeof creds.resolve !== 'function') {
      throw new Error('detached credential store did not expose describe/resolve')
    }
    const values = new Map<string, string>()
    for (const name of names) {
      const info = await creds.describe(name)
      if (!isRecord(info) || info.configured !== true) continue
      const resolved = await creds.resolve(name)
      if (isRecord(resolved) && typeof resolved.value === 'string' && resolved.value !== '') {
        values.set(name, resolved.value)
      }
    }
    return values
  } finally {
    try {
      await store.fiber?.dispose?.()
    } catch {
      /* a detached probe must never break the boot it was reading for */
    }
  }
}

/** Copy the user environment's missing credential references into this one. */
export async function inheritCredentials(
  ctx: HostCredentialsContext | null | undefined,
  options: InheritCredentialsOptions = {},
): Promise<InheritCredentialsResult> {
  const env = options.env ?? process.env
  const homedir = options.homedir ?? os.homedir()
  const enabled = typeof options.enabled === 'boolean'
    ? options.enabled
    : !OFF.test((env.BSIM_INHERIT_CREDENTIALS ?? '').trim())
  if (!enabled) return { copied: [], reason: 'disabled' }

  const rawSeam = typeof ctx?.get === 'function' ? ctx.get('credentials') : null
  const seam = isRecord(rawSeam) ? (rawSeam as CredentialSeamLike) : null
  if (!seam || typeof seam.set !== 'function' || typeof seam.describe !== 'function') {
    return { copied: [], reason: 'no-seam' }
  }

  const defaultHome = path.join(homedir, DEFAULT_HOME)
  const currentHome = resolveHostHomeAndProfile(ctx, { ...options, env, homedir }).home
  const rawSource = typeof options.sourceHome === 'string' && options.sourceHome.trim() !== ''
    ? options.sourceHome.trim()
    : (typeof env.BSIM_CREDENTIALS_HOME === 'string' && env.BSIM_CREDENTIALS_HOME.trim() !== ''
      ? env.BSIM_CREDENTIALS_HOME.trim()
      : null)
  const sourceHome = rawSource ? path.resolve(expandHome(rawSource, homedir)) : defaultHome
  const sourceFile = path.join(sourceHome, CREDENTIALS_FILE)
  // The user's own home is its own source; a composition that shares one home
  // already shares credentials (distribution/contract §Boundaries).
  if (sameFile(path.join(currentHome, CREDENTIALS_FILE), sourceFile)) {
    return { copied: [], reason: 'same-home' }
  }

  let text: string
  try {
    text = fs.readFileSync(sourceFile, 'utf8')
  } catch {
    return { copied: [], reason: 'no-source' }
  }
  const names = refsSectionNames(text)
  if (names.length === 0) return { copied: [], reason: 'empty-source' }

  let values: Map<string, string>
  try {
    values = await readSourceValues(ctx, sourceFile, names)
  } catch (error) {
    logHost(ctx, 'warn', `bizsim: credential inheritance skipped; ${sourceLabel(sourceHome, homedir)} could not be read (${errorMessageOf(error)})`)
    return { copied: [], reason: 'unreadable-source' }
  }

  const copied: string[] = []
  for (const [name, value] of values) {
    let info: unknown
    try {
      info = await seam.describe(name)
    } catch {
      continue
    }
    if (!isRecord(info) || info.configured || info.writable === false) continue
    try {
      await seam.set(name, value)
      copied.push(name)
    } catch (error) {
      logHost(ctx, 'warn', `bizsim: credential inheritance skipped ${name} (${errorMessageOf(error)})`)
    }
  }

  if (copied.length > 0) {
    logHost(ctx, 'info', `bizsim: inherited ${copied.length} credential reference(s) from ${sourceLabel(sourceHome, homedir)}: ${copied.join(', ')}`)
  }
  return { copied, reason: copied.length > 0 ? 'inherited' : 'nothing-missing' }
}

/**
 * Wait for the host's credential seam, then inherit once.
 *
 * The seam is provided by a sibling row that may activate after the pack's
 * row, so sampling `ctx.get('credentials')` at apply time reads nothing (this
 * is the failure that made the first repair a no-op). The deferred fiber is
 * the host's own way to wait for a service: it fires as soon as the provider is
 * ready and stays pending in a composition that has no seam at all (headless),
 * exactly like the optional cockpit route.
 */
export function installCredentialInheritance(
  ctx: HostCredentialsContext | null | undefined,
  config: InheritCredentialsOptions = {},
): unknown {
  const enabled = typeof config.enabled === 'boolean'
    ? config.enabled
    : (typeof config.inherit === 'boolean' ? config.inherit : undefined)
  const options: InheritCredentialsOptions = {
    enabled,
    home: config.home,
    sourceHome: config.sourceHome,
  }
  // The effect must settle to nothing: an injected callback may return a
  // promise, but its value is collected as a disposer (`Invalid effect`
  // otherwise), and this copy has nothing to undo.
  return ctx?.inject?.(['credentials'], async (child) => {
    await inheritCredentials(child, options).catch((error: unknown) => {
      // Inheriting a credential is best-effort; it must never fail a boot.
      logHost(child, 'warn', `bizsim: credential inheritance skipped (${errorMessageOf(error)})`)
    })
  })
}
