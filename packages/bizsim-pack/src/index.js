/**
 * BizSim host half.
 *
 * The pack's runtime value is its presets, skills, workspace seed, bsim CLI,
 * and the headless HITL answerer row. This entry is loaded by the
 * `bizsim-hitl-answerer` row in cordis.patch.yml.
 */
import { readHeadlessAnswerBatch } from './hitl/answers.mjs';
import { shellEgressDecision, webEgressDecision } from './hitl/egress.mjs';
import { registerCockpitRoutes } from './cockpit/routes.mjs';
import { installCredentialInheritance } from './host/credentials.mjs';
import { installDefaultWorkspaceBootstrap } from './host/default-workspace.mjs';
import { installPresentReceipts } from './host/receipts.mjs';
import { installSessionLink } from './host/session-link.mjs';
import { emitHostTrace, installHostLogExporter, installRuntimeToolObserver } from './host/trace-log.mjs';
import { resolveRunForSession } from './host/workspace.mjs';


/**
 * The effective run directory for host-side lookups.
 *
 * DSH owns the current directory in `workingDirectory`; the session header is
 * only the immutable original project. Use the public service when it is
 * mounted and fall back to the header for headless/test contexts.
 */
export function sessionDirectoryOf(ctx, agent) {
  const session = agent?.session;
  let service = null;
  try {
    service = typeof ctx?.get === 'function' ? ctx.get('workingDirectory') : null;
  } catch {
    service = null;
  }
  if (session && service && typeof service.get === 'function') {
    try {
      const directory = service.get(session);
      if (typeof directory === 'string' && directory.trim() !== '') return directory;
    } catch {
      // Fall through to the header; a broken optional service must not break a turn.
    }
  }
  if (session) {
    try {
      const resolved = resolveRunForSession(session, { workingDirectory: service });
      if (typeof resolved.run === 'string') return resolved.run;
    } catch {
      /* no run: the host consumer must not treat the project as a run */
    }
  }
  return null;
}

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
    const runDir = sessionDirectoryOf(ctx, exec?.agent);
    if (typeof runDir !== 'string') return next();
    const decision = shellEgressDecision(runDir, exec.name, exec.arguments)
      ?? webEgressDecision(runDir, exec.name, exec.arguments);
    if (decision) {
      const sessionId = typeof exec?.agent?.session?.header?.id === 'string'
        ? exec.agent.session.header.id
        : null;
      emitHostTrace(ctx, 'bizsim:egress', 'warn', {
        kind: 'egress.deny',
        sessionId,
        run: runDir,
        tool: typeof exec?.name === 'string' ? exec.name : null,
        reason: typeof decision.reason === 'string' ? decision.reason : null,
      });
    }
    return decision ?? next();
  });
}
