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
import { installPresentReceipts } from './host/receipts.mjs';
import { installSessionLink } from './host/session-link.mjs';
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
      /* fall through to the legacy header value */
    }
  }
  return typeof session?.header?.cwd === 'string' ? session.header.cwd : null;
}

export function apply(ctx) {
  // Present receipts travel with the case; the log remains the fallback.
  installPresentReceipts(ctx);

  // Link a newly created Lead session to its case after the log proves cwd.
  installSessionLink(ctx);

  // The cockpit route is optional: a headless profile has no webserver.
  ctx.inject(['webServer'], (child) => {
    child.effect(() => registerCockpitRoutes(child), 'bizsim: cockpit routes');
  });

  ctx.on('user-questions/request', async (request, next) => {
    const runDir = sessionDirectoryOf(ctx, request?.agent);
    if (typeof runDir !== 'string') return next();
    const batch = readHeadlessAnswerBatch(runDir, request.questions);
    return batch ?? next();
  }, { prepend: true });

  // A v2+ run with a restricted/secret source denies web tools for every role;
  // the analyst/critic also lose the tool face, so this is the second half.
  ctx.on('tools/pre-execute', async (exec, next) => {
    const runDir = sessionDirectoryOf(ctx, exec?.agent);
    if (typeof runDir !== 'string') return next();
    const decision = shellEgressDecision(runDir, exec.name, exec.arguments)
      ?? webEgressDecision(runDir, exec.name, exec.arguments);
    return decision ?? next();
  });
}
