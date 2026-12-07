/**
 * BizSim host half.
 *
 * The pack's runtime value is its presets, skills, workspace seed, bsim CLI,
 * and the headless HITL answerer row. This entry is loaded by the
 * `bizsim-hitl-answerer` row in cordis.patch.yml.
 */
import { readHeadlessAnswerBatch } from './hitl/answers.mjs';
import { answersWriteDecision, askTimeoutDecision, shellEgressDecision, webEgressDecision } from './hitl/egress.mjs';
import { registerCockpitRoutes } from './cockpit/routes.mjs';
import { installCredentialInheritance } from './host/credentials.mjs';
import { installDefaultWorkspaceBootstrap } from './host/default-workspace.mjs';
import { installPresentReceipts } from './host/receipts.mjs';
import { installSessionLink } from './host/session-link.mjs';
import { emitHostTrace, installHostLogExporter, installRuntimeToolObserver } from './host/trace-log.mjs';
import { isRunDir, resolveRunForSession } from './host/workspace.mjs';


/**
 * The effective run directory for host-side lookups.
 *
 * DSH owns the current directory in `workingDirectory`; the session header is
 * only the immutable original project. Use the public service when it returns a
 * valid run directory (including legacy sessions whose header cwd equals the run),
 * and fall back to resolveRunForSession (ownership/single-run) when `workingDirectory`
 * still points at a project workspace or is unset.
 */
function effectiveWorkingDirOf(ctx, agent) {
  const session = agent?.session;
  if (!session) return null;
  try {
    const service = typeof ctx?.get === 'function' ? ctx.get('workingDirectory') : null;
    const fromService = service && typeof service.get === 'function' ? service.get(session) : null;
    if (typeof fromService === 'string' && fromService.trim() !== '') return fromService;
  } catch {
    // Fall through to header.cwd when optional workingDirectory service throws.
  }
  return typeof session?.header?.cwd === 'string' && session.header.cwd.trim() !== ''
    ? session.header.cwd
    : null;
}

export function sessionDirectoryOf(ctx, agent) {
  const session = agent?.session;
  if (!session) return null;
  let service = null;
  let fromService = null;
  try {
    service = typeof ctx?.get === 'function' ? ctx.get('workingDirectory') : null;
    fromService = service && typeof service.get === 'function' ? service.get(session) : null;
  } catch {
    // Fall through cleanly if the optional service throws.
  }
  if (typeof fromService === 'string' && fromService.length > 0 && isRunDir(fromService)) {
    return fromService;
  }
  try {
    const resolved = resolveRunForSession(session, { workingDirectory: service });
    if (typeof resolved.run === 'string') return resolved.run;
  } catch {
    /* no run: the host consumer must not treat the project as a run */
  }
  return null;
}

/**
 * The plugin name the Loader and `--dump-config` report.
 * @type {string}
 */
export const name = 'bizsim-host';

/**
 * Standard-schema predicate for the `bizsim-hitl-answerer` row.
 *
 * `resolveConfig` in cordis validates a row only when the plugin declares a
 * `Config` and otherwise accepts the object verbatim, so a typo in
 * `cordis.patch.yml` would reach a consumer that silently ignores it. This
 * object closes that hole without adding a dependency: it implements the
 * standard-schema `~standard.validate` seam cordis already calls.
 *
 * Unknown keys fail rather than pass through: a misspelled `defaultWorkspac`
 * is the exact failure this exists to catch. Leaves are validated where the
 * consumer would otherwise throw or silently fall back.
 */
export const Config = {
  '~standard': {
    version: 1,
    vendor: 'bizsim-pack',
    /**
     * Validate one row config.
     * @param {unknown} value - the parsed YAML `config:` block
     * @returns {{ value: object } | { issues: Array<{ message: string, path?: string[] }> }}
     */
    validate(value) {
      /** @type {Array<{ message: string, path?: string[] }>} */
      const issues = [];
      const isPlainObject = (input) => typeof input === 'object' && input !== null && !Array.isArray(input);
      if (value === undefined || value === null) return { value: {} };
      if (!isPlainObject(value)) return { issues: [{ message: '$ expected an object' }] };

      const known = new Set(['hostLog', 'credentials', 'defaultWorkspace']);
      for (const key of Object.keys(value)) {
        if (!known.has(key)) issues.push({ message: `${key} is not a known option`, path: [key] });
      }

      const checkLeaf = (group, expected) => {
        const block = value[group];
        if (block === undefined) return;
        if (!isPlainObject(block)) {
          issues.push({ message: `$.${group} expected object`, path: [group] });
          return;
        }
        const allowed = new Set(Object.keys(expected));
        for (const name of Object.keys(block)) {
          if (!allowed.has(name)) issues.push({ message: `${group}.${name} is not a known option`, path: [group, name] });
        }
        for (const [leaf, type] of Object.entries(expected)) {
          const candidate = block[leaf];
          if (candidate === undefined) continue;
          if (type === 'string' && typeof candidate !== 'string') {
            issues.push({ message: `$.${group}.${leaf} expected string`, path: [group, leaf] });
          }
          if (type === 'boolean' && typeof candidate !== 'boolean') {
            issues.push({ message: `$.${group}.${leaf} expected boolean`, path: [group, leaf] });
          }
          if (type === 'object' && !isPlainObject(candidate)) {
            issues.push({ message: `$.${group}.${leaf} expected object`, path: [group, leaf] });
          }
        }
      };

      checkLeaf('hostLog', { logDir: 'string', home: 'string', enabled: 'boolean', maxBytes: 'number' });
      checkLeaf('credentials', { enabled: 'boolean', inherit: 'boolean', home: 'string', sourceHome: 'string' });
      checkLeaf('defaultWorkspace', {
        enabled: 'boolean',
        home: 'string',
        env: 'object',
        documentsDir: 'string',
        directoryName: 'string',
      });

      /** @type {{ defaultWorkspace?: { directoryName?: string }, hostLog?: { maxBytes?: number } }} */
      const blocks = value;
      const leaf = blocks.defaultWorkspace?.directoryName;
      if (typeof leaf === 'string' && !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(leaf)) {
        issues.push({
          message: '$.defaultWorkspace.directoryName must be a plain single-segment directory name',
          path: ['defaultWorkspace', 'directoryName'],
        });
      }
      const maxBytes = blocks.hostLog?.maxBytes;
      if (maxBytes !== undefined && (!Number.isInteger(maxBytes) || maxBytes <= 0)) {
        issues.push({ message: '$.hostLog.maxBytes expected positive integer', path: ['hostLog', 'maxBytes'] });
      }

      return issues.length > 0 ? { issues } : { value };
    },
  },
};

export function apply(ctx, config = {}) {
  // Persist redacted bizsim:* traces and host warn/error records through
  // Cordis's native ctx.logger.exporter() seam before later boot hooks run.
  installHostLogExporter(ctx, config?.hostLog);

  // A fresh environment must not ask the user for a key it already has
  // (BUG-095). The seam is provided by a sibling row that may activate after
  // this one, so the copy waits for it instead of sampling a missing service;
  // a composition with no seam (headless) leaves this fiber waiting, which is
  // how the optional cockpit route already behaves.
  installCredentialInheritance(ctx, config?.credentials);

  // Isolate a fresh home onto default-bsim-workspace (or configured workspace)
  // before DSH's first-use flow falls back to generic default-workspace.
  installDefaultWorkspaceBootstrap(ctx, config?.defaultWorkspace);

  // Present receipts travel with the case; the log remains the fallback.
  installPresentReceipts(ctx);

  // Link a newly created Lead session to its case after the log proves cwd.
  installSessionLink(ctx);

  // Observe finalized tool outcomes on DSH's weakest non-waterfall hook.
  installRuntimeToolObserver(ctx, (agent) => sessionDirectoryOf(ctx, agent));

  // The cockpit route is optional: a headless profile has no webserver.
  ctx.inject(['webServer'], (child) => {
    child.effect(
      () => registerCockpitRoutes(child, { defaultWorkspace: config?.defaultWorkspace }),
      'bizsim: cockpit routes',
    );
  });

  ctx.on('user-questions/request', async (request, next) => {
    const runDir = sessionDirectoryOf(ctx, request?.agent);
    if (typeof runDir !== 'string') return next();
    const batch = readHeadlessAnswerBatch(runDir, request.questions);
    if (batch) {
      const sessionId = typeof request?.agent?.session?.header?.id === 'string'
        ? request.agent.session.header.id
        : null;
      emitHostTrace(ctx, 'bizsim:hitl', 'info', {
        kind: 'hitl.headless',
        sessionId,
        run: runDir,
        questionCount: Array.isArray(request?.questions) ? request.questions.length : 0,
      });
    }
    return batch ?? next();
  }, { prepend: true });

  // A v2+ run with a restricted/secret source denies web tools for every role;
  // the analyst/critic also lose the tool face, so this is the second half.
  ctx.on('tools/pre-execute', async (exec, next) => {
    // The unbounded-ask guard runs before the run gate: the incident's `-1`
    // asks (BUG-325) fired at H0, before any case existed.
    const askDecision = askTimeoutDecision(typeof exec?.name === 'string' ? exec.name : '', exec?.arguments);
    if (askDecision) {
      const askSessionId = typeof exec?.agent?.session?.header?.id === 'string'
        ? exec.agent.session.header.id
        : null;
      emitHostTrace(ctx, 'bizsim:hitl', 'warn', {
        kind: 'ask.unbounded.deny',
        sessionId: askSessionId,
        tool: 'ask_user_question',
        code: askDecision.info?.code ?? null,
        reason: askDecision.reason,
      });
      return askDecision;
    }
    const runDir = sessionDirectoryOf(ctx, exec?.agent);
    if (typeof runDir !== 'string') return next();
    const cwd = effectiveWorkingDirOf(ctx, exec?.agent) ?? runDir;
    let decision = null;
    try {
      decision = answersWriteDecision(runDir, exec.name, exec.arguments, { cwd })
        ?? shellEgressDecision(runDir, exec.name, exec.arguments, { cwd })
        ?? webEgressDecision(runDir, exec.name, exec.arguments);
    } catch (error) {
      decision = {
        kind: 'deny',
        reason: `tool execution denied: egress guard failed closed (${error?.message ?? String(error)})`,
        info: {
          name: 'BizSimPolicyError',
          code: 'BIZSIM_EGRESS_FAIL_CLOSED',
        },
      };
    }
    if (decision) {
      const sessionId = typeof exec?.agent?.session?.header?.id === 'string'
        ? exec.agent.session.header.id
        : null;
      emitHostTrace(ctx, 'bizsim:egress', 'warn', {
        kind: 'egress.deny',
        sessionId,
        run: runDir,
        tool: typeof exec?.name === 'string' ? exec.name : null,
        code: decision.info?.code ?? null,
        reason: typeof decision.reason === 'string' ? decision.reason : null,
      });
    }
    return decision ?? next();
  });
}
