/**
 * BizSim host half.
 *
 * The pack's runtime value is its presets, skills, workspace seed, bsim CLI,
 * and the headless HITL answerer row. This entry is loaded by the
 * `bizsim-hitl-answerer` row in cordis.patch.yml.
 */
import { readHeadlessAnswerBatch } from './hitl/answers.mjs';
import { webEgressDecision } from './hitl/egress.mjs';

export function apply(ctx) {
  ctx.on('user-questions/request', async (request, next) => {
    const runDir = request?.agent?.session?.header?.cwd;
    if (typeof runDir !== 'string') return next();
    const batch = readHeadlessAnswerBatch(runDir, request.questions);
    return batch ?? next();
  });

  // A v2+ run with a restricted/secret source denies web tools for every role;
  // the analyst/critic also lose the tool face, so this is the second half.
  ctx.on('tools/pre-execute', async (exec, next) => {
    const runDir = exec?.agent?.session?.header?.cwd;
    if (typeof runDir !== 'string') return next();
    const decision = webEgressDecision(runDir, exec.name, exec.arguments);
    return decision ?? next();
  });
}
