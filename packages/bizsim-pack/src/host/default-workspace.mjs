/**
 * Dedicated default BizSim workspace (`default-bsim-workspace`).
 *
 * DSH's `workspace-controller` hardcodes `default-workspace` under
 * `<Documents>/deepseek-harness/default-workspace`, which accumulates general
 * DSH experiments and is refused by `/bizsim/run-settings` (`dsh-default-workspace`).
 * Because `WorkspaceRegistry.initializeDefault()` only runs when both the
 * registry and session history are empty, registering `default-bsim-workspace`
 * on a fresh home via the public `ctx.workspaceRegistry` seam isolates BizSim
 * cleanly without touching read-only `vendor/dsh/`.
 */
import os from 'node:os';
import path from 'node:path';
import { canonicalPath, dshHomeRoots, insidePath, packRoot } from '../lib/paths.mjs';
import { isArtifactReadError } from '../lib/read.mjs';
import { expandHome, readSetup } from '../lib/setup-record.mjs';
import { assertWorkspace, assertWorkspaceBoundary, isDirectoryPath } from '../lib/workspace.mjs';

/** Leaf directory name for BizSim's dedicated default workspace. */
export const DEFAULT_BSIM_WORKSPACE_DIR = 'default-bsim-workspace';

/** Human-facing display title for BizSim's managed default workspace. */
export const DEFAULT_BSIM_WORKSPACE_TITLE = 'BizSim';

/** DSH's generic default workspace leaf name (must never be configured as BizSim's target). */
const RESERVED_DSH_DEFAULT_DIR = 'default-workspace';

function isDocumentsDefaultWorkspace(candidate) {
  if (typeof candidate !== 'string' || candidate.trim() === '') return false;
  return path.basename(candidate) === 'default-workspace'
    && path.basename(path.dirname(candidate)) === 'deepseek-harness';
}

/**
 * True when `raw` names DSH's generic `default-workspace` (either under Documents
 * or `<DSH_HOME>/workspaces/...`, including symlinks resolving there).
 * @param {string | null | undefined} raw
 * @param {string | null | undefined} [hostHome]
 */
export function isDshDefaultWorkspace(raw, hostHome = null) {
  if (typeof raw !== 'string' || raw.trim() === '') return false;
  const trimmed = raw.trim();
  if (!path.isAbsolute(trimmed)) return false;
  const target = path.resolve(trimmed);
  let canonical = target;
  try {
    canonical = canonicalPath(target);
  } catch (error) {
    if (isArtifactReadError(error)) return false;
    throw error;
  }
  if (isDocumentsDefaultWorkspace(target) || isDocumentsDefaultWorkspace(canonical)) {
    return true;
  }
  const homes = dshHomeRoots();
  if (typeof hostHome === 'string' && hostHome.trim() !== '') homes.push(path.resolve(hostHome));
  return homes.some(
    (homeRoot) => insidePath(homeRoot, target) && insidePath(path.join(homeRoot, 'workspaces'), target),
  );
}

/** Spellings that turn automatic fresh-home bootstrap off. */
const OFF = /^(?:0|false|no|off)$/i;

function invalidDirName(raw, detail) {
  return Object.assign(
    new Error(`invalid defaultWorkspace.directoryName (${JSON.stringify(raw)}): ${detail}`),
    { code: 'invalid-default-workspace-name', status: 400 },
  );
}

function validateLeafName(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') {
    throw invalidDirName(raw, 'must be a non-empty single directory name');
  }
  const candidate = raw.trim();
  if (
    candidate === '.'
    || candidate === '..'
    || candidate.includes('/')
    || candidate.includes('\\')
    || candidate.includes('\0')
    || path.basename(candidate) !== candidate
  ) {
    throw invalidDirName(candidate, 'must be a single safe directory name without separators or traversal');
  }
  if (candidate === RESERVED_DSH_DEFAULT_DIR) {
    throw invalidDirName(candidate, `'${RESERVED_DSH_DEFAULT_DIR}' is reserved for DSH generic default workspace`);
  }
  return candidate;
}

/**
 * Resolve and validate the default BizSim workspace leaf directory name.
 * Precedence: non-default profile Cordis config `directoryName` -> `BSIM_DEFAULT_WORKSPACE_DIR` -> `default-bsim-workspace`.
 * @param {{ directoryName?: string | null, env?: Record<string, string | undefined> }} [options]
 */
export function resolveDefaultWorkspaceDirName({ directoryName = undefined, env = process.env } = {}) {
  const configured = directoryName !== undefined && directoryName !== null
    ? validateLeafName(directoryName)
    : null;
  if (configured !== null && configured !== DEFAULT_BSIM_WORKSPACE_DIR) {
    return configured;
  }
  const rawEnv = env?.BSIM_DEFAULT_WORKSPACE_DIR;
  if (typeof rawEnv === 'string' && rawEnv.trim() !== '') {
    return validateLeafName(rawEnv);
  }
  return configured ?? DEFAULT_BSIM_WORKSPACE_DIR;
}

/** A logger call that boot must survive: logging is best-effort. */
function log(ctx, level, message) {
  try {
    if (typeof ctx?.logger === 'function') {
      ctx.logger('bizsim:host')?.[level]?.(message);
      return;
    }
    ctx?.logger?.[level]?.(message);
  } catch {
    /* a logger is not a dependency of a boot */
  }
}

/** Optional host service lookup returning null when unregistered. */
function hostService(ctx, name) {
  try {
    return ctx?.get?.(name) ?? null;
  } catch {
    // bizsim-lint-allow no-silent-error-collapse: optional DSH host service returns null when absent
    return null;
  }
}

/**
 * Resolve the Documents directory without spawning a subprocess.
 * Order: explicit `documentsDir`, `BSIM_DOCUMENTS_DIR`, Linux `XDG_DOCUMENTS_DIR`,
 * then `<homedir>/Documents`.
 * @param {{ env?: Record<string, string | undefined>, platform?: string, homedir?: string, documentsDir?: string | null }} [options]
 */
export function resolveDocumentsDir({
  env = process.env,
  platform = process.platform,
  homedir = os.homedir(),
  documentsDir = null,
} = {}) {
  const explicit = typeof documentsDir === 'string' && documentsDir.trim() !== ''
    ? documentsDir.trim()
    : (typeof env.BSIM_DOCUMENTS_DIR === 'string' && env.BSIM_DOCUMENTS_DIR.trim() !== ''
      ? env.BSIM_DOCUMENTS_DIR.trim()
      : null);
  if (explicit) return path.resolve(expandHome(explicit));
  if (platform === 'linux') {
    const xdg = typeof env.XDG_DOCUMENTS_DIR === 'string' ? env.XDG_DOCUMENTS_DIR.trim() : '';
    if (xdg !== '' && path.isAbsolute(xdg) && path.resolve(xdg) !== path.resolve(homedir)) {
      return path.resolve(xdg);
    }
  }
  return path.join(homedir, 'Documents');
}

/**
 * Canonical path for BizSim's dedicated default workspace:
 * `<Documents>/deepseek-harness/<directoryName>` (default `default-bsim-workspace`).
 * @param {{ env?: Record<string, string | undefined>, platform?: string, homedir?: string, documentsDir?: string | null, directoryName?: string | null }} [options]
 */
export function defaultBsimWorkspacePath(options = {}) {
  const leaf = resolveDefaultWorkspaceDirName(options);
  return path.join(resolveDocumentsDir(options), 'deepseek-harness', leaf);
}

/**
 * Authoritative DSH home and profile name inside a running host.
 * Precedence for home: explicit `options.home` -> `ctx.get('profileContext').home`
 * -> `env.DSH_HOME` -> `env.BSIM_HOME` -> `~/.dsh`. Inside a booted host,
 * `DSH_HOME` / `profileContext.home` always outranks ambient `BSIM_HOME` so
 * the plugin reads the same home DSH writes storages into (BUG-403).
 */
export function resolveHostHomeAndProfile(ctx, options = {}) {
  const profileCtx = hostService(ctx, 'profileContext');
  const env = options.env ?? process.env;
  const homedir = options.homedir ?? os.homedir();
  const explicitHome = typeof options.home === 'string' && options.home.trim() !== ''
    ? path.resolve(expandHome(options.home.trim(), homedir))
    : null;
  const ctxHome = typeof profileCtx?.home === 'string' && profileCtx.home.trim() !== ''
    ? path.resolve(expandHome(profileCtx.home.trim(), homedir))
    : null;
  const envDshHome = typeof env?.DSH_HOME === 'string' && env.DSH_HOME.trim() !== ''
    ? path.resolve(expandHome(env.DSH_HOME.trim(), homedir))
    : null;
  const envBsimHome = typeof env?.BSIM_HOME === 'string' && env.BSIM_HOME.trim() !== ''
    ? path.resolve(expandHome(env.BSIM_HOME.trim(), homedir))
    : null;
  const home = explicitHome ?? ctxHome ?? envDshHome ?? envBsimHome ?? path.resolve(homedir, '.dsh');
  const explicitProfile = typeof options.profile === 'string' && options.profile.trim() !== ''
    ? options.profile.trim()
    : null;
  const ctxProfile = typeof profileCtx?.name === 'string' && profileCtx.name.trim() !== ''
    ? profileCtx.name.trim()
    : null;
  return { home, profile: explicitProfile ?? ctxProfile };
}

/**
 * Single-owner startup workspace resolver shared by `bootstrapDefaultWorkspace`
 * and `GET /bizsim/workspace`. Validates every existing candidate through
 * `assertWorkspace` so protected roots, run sets, and run bundles are never
 * advertised as usable workspaces (`BUG-406`), and scopes `setup.json` reads to
 * the host's own running profile (`BUG-402`).
 * @param {any} ctx
 * @param {{ env?: Record<string, string | undefined>, home?: string, profile?: string | null }} [options]
 */
export function resolveConfiguredStartupWorkspace(ctx, options = {}) {
  const env = options.env ?? process.env;
  const { home, profile } = resolveHostHomeAndProfile(ctx, options);
  const candidates = [];
  if (typeof env?.BSIM_WORKSPACE === 'string' && env.BSIM_WORKSPACE.trim() !== '') {
    candidates.push({ raw: env.BSIM_WORKSPACE.trim(), source: 'env' });
  }
  try {
    const record = readSetup(home, profile ?? undefined);
    if (typeof record?.workspace?.path === 'string' && record.workspace.path.trim() !== '') {
      candidates.push({ raw: record.workspace.path.trim(), source: 'setup' });
    }
  } catch {
    /* unreadable setup.json falls back to default-bsim-workspace */
  }
  let missingFallback = null;
  for (const candidate of candidates) {
    const resolved = path.resolve(expandHome(candidate.raw));
    try {
      assertWorkspaceBoundary(canonicalPath(resolved), { packRoot: packRoot(), home });
    } catch {
      /* path inside a protected root (even missing or dangling symlink) is refused */
      continue;
    }
    if (!isDirectoryPath(resolved)) {
      if (!missingFallback) {
        missingFallback = { workspace: resolved, canonical: null, source: candidate.source, exists: false };
      }
      continue;
    }
    try {
      const canonical = assertWorkspace(resolved, { packRoot: packRoot(), home });
      return { workspace: resolved, canonical, source: candidate.source, exists: true };
    } catch {
      /* invalid/protected startup workspace candidate is skipped in favor of next valid option */
    }
  }
  return missingFallback ?? { workspace: null, canonical: null, source: null, exists: false };
}

/** True when the DSH home already has any workspace or session history. */
async function hasExistingHostHistory(ctx, registry) {
  const existingWorkspaces = typeof registry.list === 'function' ? registry.list() : [];
  if (Array.isArray(existingWorkspaces) && existingWorkspaces.length > 0) return true;
  if (Array.isArray(registry.archivedSessionIds) && registry.archivedSessionIds.length > 0) return true;
  const sessions = hostService(ctx, 'sessions');
  if (sessions && typeof sessions.list === 'function') {
    const live = sessions.list();
    if (Array.isArray(live) && live.length > 0) return true;
  }
  const persistence = hostService(ctx, 'sessionPersistence');
  if (persistence && typeof persistence.list === 'function') {
    const stored = await persistence.list();
    if (Array.isArray(stored) && stored.length > 0) return true;
  }
  return false;
}

/**
 * Give the dedicated `default-bsim-workspace` entity a human-friendly `'BizSim'`
 * title via `entity.setTitle`, guarded against duplicate titles and errors.
 * Custom `directoryName` overrides preserve their own title.
 */
async function applyDefaultWorkspaceTitle(ctx, registry, entity, leaf) {
  if (leaf !== DEFAULT_BSIM_WORKSPACE_DIR) return;
  if (!entity || typeof entity.setTitle !== 'function') return;
  if (entity.title === DEFAULT_BSIM_WORKSPACE_TITLE) return;
  const listed = typeof registry?.list === 'function' ? registry.list() : [];
  const conflict = listed.some((item) => item
    && item.title === DEFAULT_BSIM_WORKSPACE_TITLE
    && item.id !== entity.id
    && item.path !== entity.path);
  if (conflict) return;
  try {
    await entity.setTitle(DEFAULT_BSIM_WORKSPACE_TITLE);
  } catch (error) {
    log(ctx, 'warn', `bizsim: failed to setTitle('${DEFAULT_BSIM_WORKSPACE_TITLE}'): ${error?.message ?? String(error)}`);
  }
}

/**
 * Ensure `<Documents>/deepseek-harness/default-bsim-workspace` exists (validated
 * through `assertWorkspace`) and is registered in `ctx.workspaceRegistry`.
 * @param {any} ctx
 * @param {{ env?: Record<string, string | undefined>, home?: string, documentsDir?: string | null, directoryName?: string | null, homedir?: string, platform?: string }} [options]
 */
export async function ensureDefaultBsimWorkspace(ctx, options = {}) {
  const registry = hostService(ctx, 'workspaceRegistry');
  if (!registry || typeof registry.create !== 'function') {
    throw Object.assign(new Error('workspaceRegistry service is unavailable'), { code: 'workspace-registry-unavailable', status: 503 });
  }
  const { home } = resolveHostHomeAndProfile(ctx, options);
  const leaf = resolveDefaultWorkspaceDirName(options);
  const candidate = defaultBsimWorkspacePath({ ...options, directoryName: leaf });
  const target = assertWorkspace(candidate, { packRoot: packRoot(), home, create: true });

  let existing = null;
  if (typeof registry.resolveByPath === 'function') {
    existing = await registry.resolveByPath(target);
  }
  if (existing) {
    if (!existing.title || existing.title === leaf) {
      await applyDefaultWorkspaceTitle(ctx, registry, existing, leaf);
    }
    return {
      workspaceId: existing.id ?? existing.workspaceId,
      path: existing.path,
      title: existing.title ?? leaf,
      created: false,
    };
  }
  const created = await registry.create(target);
  await applyDefaultWorkspaceTitle(ctx, registry, created, leaf);
  return {
    workspaceId: created.id ?? created.workspaceId,
    path: created.path,
    title: created.title ?? leaf,
    created: true,
  };
}

/**
 * Bootstrap a dedicated default workspace on a fresh empty DSH home.
 * Never mutates an existing home with workspaces or sessions.
 * @param {any} ctx
 * @param {{ enabled?: boolean, env?: Record<string, string | undefined>, home?: string, documentsDir?: string | null, directoryName?: string | null, homedir?: string, platform?: string }} [options]
 */
export async function bootstrapDefaultWorkspace(ctx, options = {}) {
  const env = options.env ?? process.env;
  const enabled = typeof options.enabled === 'boolean'
    ? options.enabled
    : !OFF.test(String(env.BSIM_AUTO_DEFAULT_WORKSPACE ?? '').trim());
  if (!enabled) return { workspace: null, source: null, reason: 'disabled' };

  const registry = hostService(ctx, 'workspaceRegistry');
  if (!registry || (typeof registry.create !== 'function' && typeof registry.initializeDefault !== 'function')) {
    return { workspace: null, source: null, reason: 'no-registry' };
  }
  const { home } = resolveHostHomeAndProfile(ctx, options);
  const resolvedStartup = resolveConfiguredStartupWorkspace(ctx, { ...options, env, home });
  const configured = resolvedStartup.exists && resolvedStartup.canonical
    ? { path: resolvedStartup.canonical, source: resolvedStartup.source }
    : null;

  if (await hasExistingHostHistory(ctx, registry)) {
    // An explicit launch workspace is an operator instruction, not a default. A dev
    // wrapper passes BSIM_WORKSPACE on every start; the old early return dropped it
    // silently on any home with history, so the host kept listing its own workspaces
    // while `gui.sh --json` reported the requested path — a case created there was
    // never visible, and the wrapper's workspace claim was simply false. Registering
    // (never re-defaulting) makes the reported workspace true and leaves the user's
    // own default untouched.
    const explicitLaunch = typeof env.BSIM_WORKSPACE === 'string' && env.BSIM_WORKSPACE.trim() !== '';
    if (explicitLaunch && configured && configured.source === 'env') {
      const already = typeof registry.resolveByPath === 'function'
        ? await registry.resolveByPath(configured.path)
        : null;
      const entity = already ?? (typeof registry.create === 'function' ? await registry.create(configured.path) : null);
      if (entity) {
        const workspace = {
          workspaceId: entity.id ?? entity.workspaceId,
          path: entity.path,
          title: entity.title ?? path.basename(configured.path),
        };
        if (!already) log(ctx, 'info', `bizsim: registered launch workspace ${workspace.title} (env)`);
        return { workspace, source: 'env', reason: already ? 'already-registered' : 'registered' };
      }
    }
    return { workspace: null, source: null, reason: 'not-empty' };
  }
  const source = configured ? configured.source : 'default';
  const prepareTarget = () => (configured
    ? configured.path
    : assertWorkspace(defaultBsimWorkspacePath(options), { packRoot: packRoot(), home, create: true }));

  let target = configured ? configured.path : defaultBsimWorkspacePath(options);
  let entity = null;
  if (typeof registry.initializeDefault === 'function') {
    entity = await registry.initializeDefault(async () => {
      target = prepareTarget();
      return target;
    });
  } else {
    target = prepareTarget();
    entity = await registry.create(target);
  }
  if (!entity) {
    return { workspace: null, source: null, reason: 'not-empty' };
  }
  if (source === 'default') {
    await applyDefaultWorkspaceTitle(ctx, registry, entity, resolveDefaultWorkspaceDirName(options));
  }
  const workspace = {
    workspaceId: entity.id ?? entity.workspaceId,
    path: entity.path,
    title: entity.title ?? path.basename(target),
  };
  log(ctx, 'info', `bizsim: registered initial workspace ${workspace.title} (${source})`);
  return { workspace, source, reason: 'bootstrapped' };
}

/**
 * Wait for DSH's `workspaceRegistry` + `sessions` services and bootstrap
 * `default-bsim-workspace` on a fresh home once. Best-effort: never fails boot.
 * @param {any} ctx
 * @param {{ enabled?: boolean, env?: Record<string, string | undefined>, home?: string, documentsDir?: string | null, directoryName?: string | null }} [config]
 */
export function installDefaultWorkspaceBootstrap(ctx, config = {}) {
  const options = {
    enabled: typeof config?.enabled === 'boolean' ? config.enabled : undefined,
    env: config?.env,
    home: config?.home,
    documentsDir: config?.documentsDir,
    directoryName: config?.directoryName,
  };
  if (typeof ctx?.inject !== 'function') return undefined;
  return ctx.inject(['workspaceRegistry', 'sessions'], async (child) => {
    await bootstrapDefaultWorkspace(child, options).catch((error) => {
      log(child, 'warn', `bizsim: default workspace bootstrap skipped (${error?.message ?? error})`);
    });
  });
}
