import path from 'node:path';
import { SHELL_TOOLS as HOST_SHELL_TOOLS, WRITE_TOOLS as HOST_WRITE_TOOLS } from '../../host/trace-log.mjs';
import { planDigest } from '../digest.ts';
import { comparisonSet } from '../decisions.ts';
import { caseFiles } from '../read.ts';
import { childSessionsForRun } from '../trace.ts';
import { describeSessionLookup, forEachSessionEvent, isSessionId } from '../session-log.ts';
import { headerValue, sectionBody, sectionTable } from '../md.ts';
import { readState, stateSchemaVersion } from '../state.ts';
import { iterationNumber } from '../decisions.ts';

function comparisonRoundOf(state) {
  return typeof state.comparison_round === 'number' && Number.isInteger(state.comparison_round) ? state.comparison_round : 0;
}

const LANE_FILES = ['PLAN.md', 'EXECUTE.md', 'VALIDATE.md', 'DISPOSITION.md'];

/** The one candidate-lane path the run manual must document. */
export const CANDIDATE_PEV_PATH = 'candidates/C*/pev/c/iter-<n>';

function checkLaneHeaders(files, errors, rel, name, iterDir, expected) {
  for (const file of ['PLAN.md', 'VALIDATE.md']) {
    const target = path.join(iterDir, file);
    if (!files.exists(target)) continue;
    const text = files.read(target);
    for (const [key, value] of Object.entries(expected)) {
      const actual = headerValue(text, key);
      if (actual !== value) {
        errors.push(`${rel}/${name}/${file} ${key} ${actual ?? 'missing'} does not match ${value}`);
      }
    }
  }
}


const HOOK_ID = /^H-\d+$/;
const DISPOSITIONS = new Set(['accept', 'reject', 'defer']);

/** First table under any of the given headings, case-insensitive. */
function tableUnder(text, names) {
  for (const name of names) {
    const table = sectionTable(text, name);
    if (table) return table;
  }
  return null;
}

/** First matching column index, or -1. Table headers are lower-case. */
function column(table, names) {
  for (const name of names) {
    const index = table.headers.indexOf(name);
    if (index >= 0) return index;
  }
  return -1;
}

function dataRows(table) {
  return table.data.filter((cells) => cells.some((cell) => String(cell ?? '').trim() !== ''));
}

function nonEmpty(cell) {
  return String(cell ?? '').trim() !== '';
}

/**
 * Check the evidence a PEV pass claims: hook coverage, per-hook evidence,
 * verdict consistency, finding dispositions, validator identity, and the
 * attempt cap. Fail stays a gate failure; the caller owns the block escalation.
 */
function checkPlanHooks(plan, rel, errors) {
  const hooks = tableUnder(plan, ['Hooks']);
  const hookIds = new Set();
  if (!hooks) {
    errors.push(`${rel}: PLAN.md has no ## Hooks table`);
    return hookIds;
  }
  const idCol = column(hooks, ['hook_id']);
  const checkCol = column(hooks, ['check', 'what it checks']);
  const evidenceCol = column(hooks, ['required evidence', 'evidence']);
  const passCol = column(hooks, ['pass condition', 'pass/fail criterion']);
  if (idCol < 0) errors.push(`${rel}: PLAN.md Hooks is missing hook_id`);
  if (checkCol < 0 || evidenceCol < 0 || passCol < 0) {
    errors.push(`${rel}: PLAN.md Hooks must name a check, required evidence, and a pass condition`);
  }
  const rows = dataRows(hooks);
  if (rows.length === 0) errors.push(`${rel}: PLAN.md Hooks has no row`);
  for (const cells of rows) {
    const id = String(cells[idCol] ?? '').trim();
    if (!HOOK_ID.test(id)) errors.push(`${rel}: PLAN.md hook id ${id || 'missing'} is not H-<n>`);
    else if (hookIds.has(id)) errors.push(`${rel}: PLAN.md hook ${id} is duplicated`);
    else hookIds.add(id);
    for (const [label, index] of [['check', checkCol], ['required evidence', evidenceCol], ['pass condition', passCol]]) {
      if (index >= 0 && !nonEmpty(cells[index])) errors.push(`${rel}: PLAN.md ${id || 'hook'} has empty ${label}`);
    }
  }
  return hookIds;
}

function readVerdict(text) {
  const raw = headerValue(text, 'validation_verdict');
  return raw ? raw.split(/\s+/)[0].toLowerCase() : null;
}

function checkValidateEvidence(validate, hookIds, rel, errors) {
  const verdict = readVerdict(validate);
  if (verdict && !['pass', 'fail', 'human_review_required'].includes(verdict)) {
    errors.push(`${rel}: VALIDATE.md validation_verdict ${verdict} is not pass|fail|human_review_required`);
  }

  const results = tableUnder(validate, ['Hook results', 'Hook Results']);
  if (!results) errors.push(`${rel}: VALIDATE.md has no ## Hook results table`);
  const resultIds = new Set();
  let failingHook = false;
  if (results) {
    const idCol = column(results, ['hook_id']);
    const resultCol = column(results, ['result']);
    const evidenceCol = column(results, ['evidence']);
    if (idCol < 0 || resultCol < 0 || evidenceCol < 0) {
      errors.push(`${rel}: VALIDATE.md Hook results must name hook_id, result, and evidence`);
    }
    for (const cells of dataRows(results)) {
      const id = String(cells[idCol] ?? '').trim();
      if (!hookIds.has(id)) errors.push(`${rel}: VALIDATE.md result ${id || 'missing'} does not match a PLAN hook`);
      if (resultIds.has(id)) errors.push(`${rel}: VALIDATE.md result ${id} is duplicated`);
      resultIds.add(id);
      const result = String(cells[resultCol] ?? '').trim().toLowerCase();
      if (result !== 'pass' && result !== 'fail') errors.push(`${rel}: VALIDATE.md hook ${id || 'missing'} result ${result || 'missing'} is not pass|fail`);
      if (result === 'fail') failingHook = true;
      if (!nonEmpty(cells[evidenceCol])) errors.push(`${rel}: VALIDATE.md hook ${id || 'missing'} has no evidence`);
    }
    for (const id of hookIds) {
      if (!resultIds.has(id)) errors.push(`${rel}: VALIDATE.md is missing a result for ${id}`);
    }
  }

  const findings = tableUnder(validate, ['Findings']);
  if (!findings) errors.push(`${rel}: VALIDATE.md has no ## Findings table`);
  const findingIds = new Set();
  let critical = false;
  if (findings) {
    const idCol = column(findings, ['finding_id']);
    const severityCol = column(findings, ['severity']);
    if (idCol < 0 || severityCol < 0) errors.push(`${rel}: VALIDATE.md Findings must name finding_id and severity`);
    for (const cells of dataRows(findings)) {
      const id = String(cells[idCol] ?? '').trim();
      if (!id) errors.push(`${rel}: VALIDATE.md finding has no id`);
      else if (findingIds.has(id)) errors.push(`${rel}: VALIDATE.md finding ${id} is duplicated`);
      else findingIds.add(id);
      if (String(cells[severityCol] ?? '').trim().toUpperCase() === 'CRITICAL') critical = true;
    }
  }
  if (verdict === 'pass' && failingHook) errors.push(`${rel}: VALIDATE.md says pass but a hook result is fail`);
  if (verdict === 'pass' && critical) errors.push(`${rel}: VALIDATE.md says pass but a CRITICAL finding exists`);
  return { verdict, findingIds };
}

/** A lane's "iteration N" is one directory; a second spelling is malformed. */
function checkIterationUniqueness(valid, rel, errors) {
  const byNumber = new Map();
  for (const entry of valid) {
    const seen = byNumber.get(entry.number);
    if (seen === undefined) byNumber.set(entry.number, entry.name);
    else errors.push(`${rel}/${entry.name} and ${rel}/${seen} are the same iteration`);
  }
}

const NON_PASS_NEXT =
  /\b(?:repair(?:s|ed|ing)?|escalat(?:e|es|ed|ing|ion)|block(?:s|ed|ing)?|human[_\s-]review)\b|修复|整改|修正|返工|补修|重做|重跑|升级|上报|阻塞|阻断|暂停|中止|人工复核|人工评审|人工确认|人工介入/i;

function checkDispositions(disposition, findingIds, verdict, rel, errors) {
  const dispositions = tableUnder(disposition, ['Disposition', 'Finding Dispositions']);
  // A missing table yields the single table error; it is not a reason to skip
  // the document: `## Next` is required whatever the table says.
  if (!dispositions && findingIds.size > 0) errors.push(`${rel}: DISPOSITION.md has no disposition table for its findings`);
  if (dispositions) checkDispositionRows(dispositions, findingIds, rel, errors);
  const next = sectionBody(disposition, 'Next');
  if (!next || !next.trim()) errors.push(`${rel}: DISPOSITION.md has no ## Next`);
  else if (verdict !== 'pass' && !NON_PASS_NEXT.test(next)) {
    errors.push(`${rel}: DISPOSITION.md Next does not name repair|escalate|block|human_review on a non-pass`);
  }
}

/** The row rules a present disposition table owes. */
function checkDispositionRows(dispositions, findingIds, rel, errors) {
  const idCol = column(dispositions, ['finding_id']);
  const actionCol = column(dispositions, ['disposition']);
  const reasonCol = column(dispositions, ['reason']);
  const landingCol = column(dispositions, ['landing']);
  if (idCol < 0 || actionCol < 0) errors.push(`${rel}: DISPOSITION.md must name finding_id and disposition`);
  for (const cells of dataRows(dispositions)) {
    const id = String(cells[idCol] ?? '').trim();
    if (!id) continue;
    if (!findingIds.has(id)) errors.push(`${rel}: DISPOSITION.md ${id} does not match a finding`);
    if (!DISPOSITIONS.has(String(cells[actionCol] ?? '').trim().toLowerCase())) {
      errors.push(`${rel}: DISPOSITION.md ${id} disposition ${String(cells[actionCol] ?? '').trim() || 'missing'} is not accept|reject|defer`);
    }
    if (reasonCol >= 0 && !nonEmpty(cells[reasonCol])) errors.push(`${rel}: DISPOSITION.md ${id} has no reason`);
    if (landingCol >= 0 && !nonEmpty(cells[landingCol])) errors.push(`${rel}: DISPOSITION.md ${id} has no landing`);
  }
  for (const id of findingIds) {
    const found = dataRows(dispositions).some((cells) => String(cells[idCol] ?? '').trim() === id);
    if (!found) errors.push(`${rel}: DISPOSITION.md has no disposition for ${id}`);
  }
}

const WRITE_TOOLS = new Set([
  ...HOST_WRITE_TOOLS,
  'multi_replace_file_content',
  'patch',
]);
const SHELL_TOOLS = new Set([...HOST_SHELL_TOOLS, 'shell', 'run_command', 'terminal']);
const SHELL_REDIRECT_VALIDATE = /(?:^|[\s;|&(])(?:\d+|&)?>>?\s*(?!\/dev\/null\b)(?!&\d)["']?[^\s;|&"'`<>()]*?validate\.md\b/i;
const SHELL_MUTATE = /(?:tee\b|sed\s+-i|perl\b|python|ruby\b|\bnode\b[^\n]*(?:\s(?:-e|--eval|-p|--print)\b|--input-type)|\bmv\b|\bcp\b|\brm\b|\bln\b|\binstall\b|\bdd\b|\btouch\b|\bchmod\b|\b(?:Set-Content|Add-Content|Out-File|New-Item|Move-Item|Copy-Item|Remove-Item|Clear-Content)\b)/i;

function toolInputText(input) {
  if (typeof input === 'string') return input;
  if (!input || typeof input !== 'object') return '';
  return JSON.stringify(input);
}

function shellCommandText(rawInput, fallbackPayload) {
  let obj = rawInput;
  if (typeof rawInput === 'string' && rawInput.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(rawInput);
      if (parsed && typeof parsed === 'object') obj = parsed;
    } catch {
      // Malformed/partial JSON string falls back to raw command text inspection.
    }
  }
  if (typeof obj === 'string') return obj.replaceAll('\\', '/');
  if (obj && typeof obj === 'object') {
    const cmd = obj.command ?? obj.CommandLine;
    if (typeof cmd === 'string') return cmd.replaceAll('\\', '/');
  }
  return fallbackPayload;
}

function mutatingValidateToolCall(event) {
  if (event?.type !== 'tool/call') return null;
  const data = event.data ?? {};
  const msg = data.message ?? {};
  const name = String(msg.name ?? data.name ?? data.tool ?? '').trim();
  const lower = name.toLowerCase();
  const rawInput = msg.input ?? msg.arguments ?? data.arguments ?? data.input ?? data.args;
  const payload = toolInputText(rawInput).replaceAll('\\', '/');
  if (!/validate\.md/i.test(payload)) return null;
  if ((lower === 'str_replace_editor' && rawInput?.command !== 'view')
    || WRITE_TOOLS.has(lower)
    || /^(write|edit|patch|replace)/.test(lower)) {
    return { tool: name || 'write', payload };
  }
  if (SHELL_TOOLS.has(lower)) {
    const cmdText = shellCommandText(rawInput, payload);
    if (SHELL_REDIRECT_VALIDATE.test(cmdText) || SHELL_MUTATE.test(cmdText)) {
      return { tool: name || 'bash', payload };
    }
  }
  return null;
}

/** Load child sessions and Lead VALIDATE.md tampering calls once per checkPev run. */
function loadLeadPevEvidence(runDir, state, cache) {
  if (cache.loaded) return cache;
  cache.loaded = true;
  cache.children = childSessionsForRun(runDir, state.session_id);
  const lookup = describeSessionLookup(state.session_id);
  if (!lookup.log) return cache;
  try {
    forEachSessionEvent(lookup.log, (event) => {
      const match = mutatingValidateToolCall(event);
      if (match) cache.mutatingCalls.push(match);
    });
  } catch (error) {
    cache.logError = error?.message ?? String(error);
  }
  return cache;
}

function checkLeadValidateTampering(cache, rel, errors) {
  if (cache.logError) {
    if (!cache.logErrorReported) {
      cache.logErrorReported = true;
      errors.push(`lead session log unreadable: ${cache.logError}`);
    }
    return;
  }
  const validateLower = `${rel}/VALIDATE.md`.replaceAll('\\', '/').toLowerCase();
  let matchedTool = null;
  for (const call of cache.mutatingCalls) {
    if (call.payload.toLowerCase().includes(validateLower)) matchedTool = call.tool;
  }
  if (matchedTool) {
    errors.push(`${rel}: Lead session directly modified VALIDATE.md (${matchedTool})`);
  }
}

function checkValidatorEvidence(validate, { state, runDir, rel, errors, notes, leadCache }) {
  const validatedBy = headerValue(validate, 'validated_by');
  if (!validatedBy) {
    errors.push(`${rel}: VALIDATE.md missing validated_by`);
  } else if (validatedBy !== 'validator' && !isSessionId(validatedBy)) {
    errors.push(`${rel}: VALIDATE.md validated_by ${validatedBy} must be validator or a validator child session id`);
  }
  const configuredHome = (process.env.DSH_HOME || '').trim() || (process.env.BSIM_HOME || '').trim();
  if (!configuredHome) {
    notes.push('validator child evidence unavailable: DSH_HOME unset');
  } else if (!state?.session_id) {
    notes.push('validator child evidence unavailable: no linked session');
  } else {
    const evidence = loadLeadPevEvidence(runDir, state, leadCache);
    const validators = evidence.children.filter((child) => child.agentPreset === 'validator');
    if (validators.some((child) => child.unavailable)) errors.push(`${rel}: validator child session unavailable`);
    if (validators.length === 0) errors.push(`${rel}: no validator child session for this run`);
    else if (validatedBy && isSessionId(validatedBy) && !validators.some((child) => child.id === validatedBy)) {
      errors.push(`${rel}: validated_by ${validatedBy} is not a validator child`);
    }
    checkLeadValidateTampering(evidence, rel, errors);
  }
}

function checkPevEvidence({ rel, iterDir, runDir, state, errors, notes, leadCache }) {
  const files = caseFiles(runDir);
  const planFile = path.join(iterDir, 'PLAN.md');
  const validateFile = path.join(iterDir, 'VALIDATE.md');
  const dispositionFile = path.join(iterDir, 'DISPOSITION.md');
  if (!files.exists(planFile) || !files.exists(validateFile) || !files.exists(dispositionFile)) return;
  const hookIds = checkPlanHooks(files.read(planFile), rel, errors);
  const validate = files.read(validateFile);
  const { verdict, findingIds } = checkValidateEvidence(validate, hookIds, rel, errors);
  checkDispositions(files.read(dispositionFile), findingIds, verdict, rel, errors);
  checkValidatorEvidence(validate, { state, runDir, rel, errors, notes, leadCache });
}

function checkAttempts(valid, rel, errors) {
  if (valid.length > 3) {
    errors.push(`${rel}: ${valid.length} attempts; cap is 3 (initial + two retries)`);
  }
}

export function checkPev(runDir) {
  const files = caseFiles(runDir);
  const errors = [];
  const notes = [];
  let state = null;
  try {
    state = readState(runDir);
  } catch (error) {
    return { ok: false, errors: [`state: ${error.message}`] };
  }
  const v4 = stateSchemaVersion(state) >= 4;
  const v7 = stateSchemaVersion(state) >= 7;
  const active = state.active_candidate;

  const lanes = [{ rel: 'pev/a', dir: path.join(runDir, 'pev/a'), kind: 'assessment' }];
  const setMembers = comparisonRoundOf(state) >= 1
    ? (comparisonSet(runDir) ?? [])
    : null;
  const memberLanes = new Set(setMembers ?? []);
  if (setMembers) {
    // A confirmed comparison set is the lane set: every member is inspected;
    // there is no single active slot in the set flow.
    for (const id of setMembers) {
      lanes.push({
        rel: `candidates/${id}/pev/c`,
        dir: path.join(runDir, 'candidates', id, 'pev/c'),
        kind: 'candidate',
        candidate: id,
      });
    }
  } else if (active) {
    lanes.push({
      rel: `candidates/${active}/pev/c`,
      dir: path.join(runDir, 'candidates', active, 'pev/c'),
      kind: 'candidate',
      candidate: active,
    });
  }

  const superseded = [];
  const candidatesRoot = path.join(runDir, 'candidates');
  if (files.exists(candidatesRoot)) {
    for (const entry of files.list(candidatesRoot)) {
      if (entry === active || memberLanes.has(entry)) continue;
      const lane = path.join(candidatesRoot, entry, 'pev/c');
      if (files.exists(lane)) superseded.push(entry);
    }
  }

  let inspected = 0;
  let candidateLanes = 0;
  const inspectedMembers = new Set();
  const leadCache = { loaded: false, children: [], mutatingCalls: [], logError: null, logErrorReported: false };
  for (const lane of lanes) {
    if (!files.exists(lane.dir)) continue;
    const iters = files.list(lane.dir).filter((entry) => entry.startsWith('iter-'));
    if (iters.length === 0) continue;

    const parsed = iters.map((name) => ({ name, number: iterationNumber(name) }));
    for (const entry of parsed.filter((entry) => entry.number === null)) {
      errors.push(`${lane.rel}/${entry.name}: invalid iteration name (expected iter-<number>)`);
    }
    const valid = parsed.filter((entry) => entry.number !== null).sort((a, b) => Number(a.number) - Number(b.number));
    if (valid.length === 0) continue;
    if (lane.kind === 'candidate') inspectedMembers.add(lane.candidate);
    checkIterationUniqueness(valid, lane.rel, errors);
    checkAttempts(valid, lane.rel, errors);

    inspected += 1;
    if (lane.kind === 'candidate') candidateLanes += 1;
    const newest = valid[valid.length - 1].name;
    const iterDir = path.join(lane.dir, newest);
    for (const file of LANE_FILES) {
      if (!files.exists(path.join(iterDir, file))) errors.push(`missing ${lane.rel}/${newest}/${file}`);
    }
    checkPevEvidence({ rel: `${lane.rel}/${newest}`, iterDir, runDir, state, errors, notes, leadCache });
    const validate = path.join(iterDir, 'VALIDATE.md');
    if (files.exists(validate)) {
      const verdict = readVerdict(files.read(validate));
      if (!verdict) {
        errors.push(`${lane.rel}/${newest}/VALIDATE.md missing validation_verdict`);
      } else if (verdict !== 'pass') {
        errors.push(`${lane.rel}/${newest} validation_verdict is ${verdict}, not pass`);
      }
    }
    if (v7 && lane.kind === 'candidate' && files.exists(validate) && !/PLAN\.md/.test(files.read(validate))) {
      errors.push(`${lane.rel}/${newest}/VALIDATE.md source set does not name PLAN.md`);
    }
    if (v4 && state.basis_digest) {
      if (lane.kind === 'assessment') {
        checkLaneHeaders(files, errors, lane.rel, newest, iterDir, {
          source_iteration: String(state.iteration),
          source_basis_digest: state.basis_digest ?? 'null',
        });
      } else {
        let digest;
        try {
          digest = planDigest(runDir, lane.candidate);
        } catch (error) {
          errors.push(`candidates/${lane.candidate}/PLAN.md unavailable: ${error.message}`);
          continue;
        }
        checkLaneHeaders(files, errors, lane.rel, newest, iterDir, {
          source_iteration: String(state.iteration),
          plan_digest: digest,
          ...(comparisonRoundOf(state) >= 1
            ? { comparison_round: String(state.comparison_round) }
            : {}),
        });
        const plan = path.join(runDir, 'candidates', lane.candidate, 'PLAN.md');
        if (files.exists(plan)) {
          const planText = files.read(plan);
          const iteration = headerValue(planText, 'source_iteration');
          const basis = headerValue(planText, 'source_basis_digest');
          if (iteration !== String(state.iteration)) {
            errors.push(`candidates/${lane.candidate}/PLAN.md source_iteration ${iteration ?? 'missing'} does not match ${state.iteration}`);
          }
          if (basis !== state.basis_digest) {
            errors.push(`candidates/${lane.candidate}/PLAN.md source_basis_digest ${basis ?? 'missing'} does not match ${state.basis_digest}`);
          }
        }
      }
    }
  }

  // Aggregate completeness: every confirmed member needs a current-round lane.
  // A member whose newest iteration is not a current-round pass already fails
  // through the per-lane checks above; a member with no lane at all fails here.
  if (setMembers) {
    for (const id of setMembers) {
      if (!inspectedMembers.has(id)) {
        errors.push(`candidates/${id}/pev/c has no current-round PEV-C iteration for comparison round ${state.comparison_round}`);
      }
    }
  }

  if (inspected === 0) {
    if (errors.length === 0 && state?.run_type === 'quick_review') {
      return { ok: true, errors, note: 'quick_review: no PEV lane required' };
    }
    errors.push('no PEV lane with iter-* (expected PEV-A or PEV-C)');
  }
  if (state?.run_type === 'decision_review' && state.phase === 'candidates' && candidateLanes === 0) {
    errors.push(setMembers
      ? 'decision_review at candidates needs a current-round PEV-C lane for every confirmed set member'
      : active
        ? `decision_review at candidates needs a candidate PEV-C lane (${CANDIDATE_PEV_PATH})`
        : 'decision_review at candidates needs an active candidate; select one first');
  }
  const allNotes = [...new Set(notes)];
  if (superseded.length > 0) allNotes.push(`superseded candidate lanes ignored: ${superseded.join(', ')}`);
  return {
    ok: errors.length === 0,
    errors,
    ...(allNotes.length > 0 ? { note: allNotes.join('; ') } : {}),
  };
}
