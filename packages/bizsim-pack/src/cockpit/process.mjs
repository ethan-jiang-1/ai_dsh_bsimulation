import path from 'node:path';
import { basisCounts } from './basis-counts.mjs';
import { selectLatestPevLane } from './projection.mjs';
import { caseFiles, finalFile, isArtifactReadError, parseJsonObject, readJsonObject } from '../lib/read.mjs';
import { panelVerdictClass } from '../lib/gates/panel.mjs';
import { comparisonSet, decisionRows, retryExhausted } from '../lib/decisions.mjs';
import { GrammarError, parseDocument } from '../lib/document.mjs';
import { validationVerdict } from '../lib/md.mjs';
import { PHASES } from '../lib/state.mjs';
import { PHASE_LOG_GATES, phaseGates } from '../lib/check.mjs';
import { hasSessionLog, listChildSubagents } from '../lib/session-log.mjs';

/**
 * Read-only process document for the cockpit. It reads only known bundle files,
 * writes nothing, bounds every list, and reports trouble in `errors[]` instead
 * of throwing.
 */

const SCHEMA = 'bizsim-process/1';
const MAX_CHECKS = 200;
const MAX_VERDICTS = 12;
const MAX_PEV_DIRS = 50;
const MAX_FILE_BYTES = 1024 * 1024;
const SUMMARY_CHARS = 180;

function readBounded(files, file, errors) {
  try {
    const stat = files.stat(file);
    if (stat === null) throw new Error('missing');
    if (stat.size > MAX_FILE_BYTES) {
      errors.push(`${file}: larger than ${MAX_FILE_BYTES} bytes; ignored`);
      return null;
    }
    return files.read(file);
  } catch (error) {
    errors.push(`${file}: ${error.message}`);
    return null;
  }
}

/** Parse the append-only checks table into rows; the header and separators are skipped. */
function parseChecks(text, errors) {
  const rows = [];
  const doc = parseDocument(String(text));
  // The append-only log is read leniently through the grammar's table structure
  // (a partial or empty-gate row is skipped), while the product gates stay
  // fail-closed on the same document.
  for (const table of [...(doc.documentTables ?? []), ...doc.sections.flatMap((section) => section.tables)]) {
    for (const cells of table.data) {
      const at = String(cells[0] ?? '').trim();
      const gate = String(cells[1] ?? '').trim();
      const result = String(cells[2] ?? '').trim();
      if (!/^\d{4}-\d{2}-\d{2}T/.test(at)) continue;
      if (!gate || !result) continue;
      rows.push({ at, gate, result });
    }
  }
  if (rows.length === 0) errors.push('logs/checks.md: no readable rows');
  return rows;
}

/** Mark `check:<g>` failures resolved when a later `advance:<phase> PASS` re-evaluates them. */
function markCoveredGates(unresolved, row, state) {
  if (row.gate.startsWith('advance:') && /PASS/i.test(row.result)) {
    const target = row.gate.slice('advance:'.length);
    const covered = phaseGates(state?.run_type ?? 'decision_review', target, state?.run_schema_version ?? 0);
    for (const name of covered) unresolved.delete(`check:${name}`);
    if (target === 'closed') unresolved.delete('publish');
    unresolved.delete(row.gate);
    return;
  }
  if (/FAIL/i.test(row.result)) unresolved.add(row.gate);
  else if (/PASS/i.test(row.result)) unresolved.delete(row.gate);
}

/** Aggregate attempts per gate name; the last row wins, the counts keep the friction. */
function aggregateGates(rows, state = null) {
  const byGate = new Map();
  const unresolved = new Set();
  for (const row of rows) {
    const current = byGate.get(row.gate) ?? { gate: row.gate, attempts: 0, fails: 0, last: null, at: null };
    current.attempts += 1;
    if (/FAIL/i.test(row.result)) current.fails += 1;
    current.last = row.result;
    current.at = row.at;
    byGate.set(row.gate, current);
    markCoveredGates(unresolved, row, state);
  }
  return { gates: [...byGate.values()], unresolved };
}

/** `comparisonSet` reads the decisions ledger; an unreadable one is data, not a crash. */
function safeComparisonSet(runDir, errors) {
  try {
    return comparisonSet(runDir);
  } catch (error) {
    if (!isArtifactReadError(error)) throw error;
    const line = `decisions/DECISIONS.md: ${error.message}`;
    if (!errors.includes(line)) errors.push(line);
    return null;
  }
}

/** Parse the decisions ledger (HITL records), newest last, through the shared reader. */
function parseHitl(runDir, errors) {
  try {
    return decisionRows(runDir).map((row) => ({
      id: row.id,
      type: row.type,
      node: row.phase,
      option: row.option,
      candidate: row.candidate,
      owner: row.owner,
      status: row.status,
    }));
  } catch (error) {
    // A directory or an unreadable ledger is reportable data for the surface.
    if (!isArtifactReadError(error)) throw error;
    errors.push(`decisions/DECISIONS.md: ${error.message}`);
    return [];
  }
}

function pushUniqueError(errors, line) {
  if (!errors.includes(line)) errors.push(line);
}

function safeRetryExhausted(runDir, members, errors) {
  if (members === null) return false;
  try {
    return retryExhausted(runDir, members);
  } catch (error) {
    if (!isArtifactReadError(error)) throw error;
    pushUniqueError(errors, `candidates: ${error.message}`);
    return false;
  }
}

function artifactPresent(files, runDir, rel, errors) {
  try {
    return files.exists(path.join(runDir, rel));
  } catch (error) {
    if (!isArtifactReadError(error)) throw error;
    pushUniqueError(errors, `${rel}: ${error.message}`);
    return false;
  }
}

function readVerdicts(runDir, errors) {
  const dir = path.join(runDir, 'panel/verdicts');
  const files = caseFiles(runDir);
  let names = [];
  try {
    if (!files.exists(dir)) return { verdicts: [], truncated: false };
    names = files.list(dir).filter((name) => name.endsWith('.json')).sort();
  } catch (error) {
    if (!isArtifactReadError(error)) throw error;
    pushUniqueError(errors, `panel/verdicts: ${error.message}`);
    return { verdicts: [], truncated: false };
  }
  const truncated = names.length > MAX_VERDICTS;
  const verdicts = [];
  for (const name of names.slice(0, MAX_VERDICTS)) {
    const text = readBounded(files, path.join(dir, name), errors);
    if (text === null) continue;
    const parsed = parseJsonObject(text, `panel/verdicts/${name}`);
    if (!parsed.ok) {
      errors.push(`panel/verdicts/${name}: ${parsed.error.message}`);
      continue;
    }
    const data = parsed.value;
    verdicts.push({
      lens: String(data.lens ?? name.replace(/\.json$/, '')),
      verdict: data.verdict ?? null,
      confidence: data.confidence ?? null,
      dissent: typeof data.dissent_note === 'string' ? data.dissent_note.slice(0, SUMMARY_CHARS) : '',
      risks: Array.isArray(data.top_risks) ? data.top_risks.length : 0,
    });
  }
  return { verdicts, truncated };
}

/** First matching column index across accepted names, or -1. */
function column(headers, names) {
  for (const name of names) {
    const index = headers.indexOf(name);
    if (index >= 0) return index;
  }
  return -1;
}

/** Finding rows from any table in the document, matched on id/severity columns. */
function readFindings(doc) {
  const items = [];
  for (const table of [...(doc.documentTables ?? []), ...doc.sections.flatMap((section) => section.tables)]) {
    const idCol = column(table.headers, ['id', 'finding_id']);
    const severityCol = column(table.headers, ['severity']);
    const locationCol = column(table.headers, ['location']);
    const descriptionCol = column(table.headers, ['description', 'required_action', 'basis_refs']);
    if (idCol < 0 || severityCol < 0) continue;
    for (const cells of table.data) {
      const id = String(cells[idCol] ?? '').trim();
      const severity = String(cells[severityCol] ?? '').trim();
      if (!/^F-\d+$/.test(id) || !/^(MINOR|MAJOR|CRITICAL)$/i.test(severity)) continue;
      const location = String(cells[locationCol] ?? '').trim();
      const description = String(cells[descriptionCol] ?? '').trim();
      items.push({
        id,
        severity: severity.toUpperCase(),
        location: location.slice(0, SUMMARY_CHARS),
        summary: (description || location).slice(0, SUMMARY_CHARS),
      });
    }
  }
  return items;
}

function readPev(runDir, state, errors) {
  const picked = selectLatestPevLane(runDir, state, errors, { maxDirs: MAX_PEV_DIRS, maxFileBytes: MAX_FILE_BYTES });
  if (!picked) return { lane: null, iteration: null, verdict: null, findings: { total: 0, minor: 0, major: 0, critical: 0 }, items: [], truncated: false };
  const { dir, iteration: latest, truncated } = picked;
  const file = path.join(dir, latest, 'VALIDATE.md');
  const files = caseFiles(runDir);
  const beforeCount = errors.length;
  const text = readBounded(files, file, errors);
  // Avoid duplicating errors already pushed by selectLatestPevLane for the same file.
  if (errors.length > beforeCount) {
    const deduped = [...new Set(errors)];
    errors.length = 0;
    errors.push(...deduped);
  }
  const items = [];
  let verdict = null;
  if (text !== null) {
    try {
      verdict = validationVerdict(text);
    } catch (error) {
      if (error instanceof GrammarError) {
        const line = `${file}: ${error.message}`;
        if (!errors.includes(line)) errors.push(line);
      } else {
        throw error;
      }
    }
    items.push(...readFindings(parseDocument(text)));
  }
  const count = (severity) => items.filter((item) => item.severity === severity).length;
  return {
    lane: picked.lane ?? null,
    iteration: latest,
    verdict,
    findings: { total: items.length, minor: count('MINOR'), major: count('MAJOR'), critical: count('CRITICAL') },
    items,
    truncated,
  };
}

function phaseArtifacts(runDir, state, verdicts, pev, errors) {
  const files = caseFiles(runDir);
  const finalPresent = (() => {
    try {
      return finalFile(runDir).isFile;
    } catch (error) {
      errors.push(`deliverables/FINAL.md: ${error.message}`);
      return false;
    }
  })();
  const quick = state.run_type === 'quick_review';
  const basisMd = artifactPresent(files, runDir, 'basis/BASIS.md', errors);
  const basisJson = artifactPresent(files, runDir, 'basis/basis.json', errors);
  return {
    intake: [{ id: 'frame', present: artifactPresent(files, runDir, 'frame/GOAL.md', errors) }],
    framed: [],
    basis: [{ id: 'basis', present: basisMd && basisJson }],
    simulated: [
      { id: 'scenario', present: artifactPresent(files, runDir, 'scenarios/SCENARIOS.md', errors) },
      { id: 'assessment', present: artifactPresent(files, runDir, 'assessment/ASSESSMENT.md', errors) },
    ],
    reviewed: [
      { id: 'panel', present: verdicts.length > 0, na: quick },
      { id: 'pev', present: Boolean(pev.iteration), na: quick },
    ],
    candidates: [],
    validated: [],
    closed: [{ id: 'final', present: finalPresent }],
  };
}

function phaseStates(state, hitl, exhausted = false) {
  const current = PHASES.indexOf(state.phase);
  const finalize = hitl.some((row) => row.type === 'review_route' && row.option === 'finalize');
  const quick = state.run_type === 'quick_review';
  return PHASES.map((id, index) => {
    let value = index < current ? 'done' : (index === current ? 'current' : 'pending');
    if (id === 'candidates' || id === 'validated') {
      if (finalize && value !== 'current') value = 'skipped';
      if (quick) value = 'n/a';
    }
    // An exhausted candidate route is terminal even when the status label was
    // never flipped: show it as blocked rather than as work in progress.
    // A superseded run is likewise terminal and must never render as active.
    if (value === 'current' && state.status === 'superseded') value = 'superseded';
    else if (value === 'current' && (state.status === 'blocked' || exhausted)) value = 'blocked';
    return { id, state: value };
  });
}

function scopeOf(hitl, state) {
  const counts = {};
  for (const row of hitl) {
    if (!row.owner) continue;
    counts[row.owner] = (counts[row.owner] ?? 0) + 1;
  }
  const owners = Object.keys(counts);
  let kind = 'unknown';
  if (owners.length && owners.every((owner) => owner === 'operator')) kind = 'simulated';
  else if (owners.length && owners.every((owner) => owner === 'user')) kind = 'human';
  else if (owners.length) kind = 'mixed';
  return { kind, owners, counts, status: state.status ?? null };
}

function basisSummary(runDir, errors) {
  const res = readJsonObject(runDir, 'basis/basis.json');
  if (res.status === 'absent') return null;
  if (!res.ok) {
    pushUniqueError(errors, `basis/basis.json: ${res.error.message}`);
    return null;
  }
  return basisCounts(res.value.items);
}

function verdictDistribution(verdicts) {
  const out = { support: 0, conditional: 0, oppose: 0, other: 0 };
  for (const verdict of verdicts) {
    const bucket = panelVerdictClass(verdict.verdict);
    if (bucket === 'support') out.support += 1;
    else if (bucket === 'conditional') out.conditional += 1;
    else if (bucket === 'oppose') out.oppose += 1;
    else out.other += 1;
  }
  return out;
}

function isDirectPevPass(pev) {
  return Boolean(pev && pev.lane === 'a' && pev.iteration && pev.verdict === 'pass');
}

/** One manager-facing stage, kept separate from the machine `state`. */
function stageOf(phase, state, unresolved, pev) {
  if (phase.state === 'n/a') return 'na';
  if (phase.id === 'validated' && phase.state === 'skipped' && isDirectPevPass(pev)) return 'na';
  if (phase.state === 'skipped') return 'skipped';
  if (phase.state === 'superseded') return 'superseded';
  if (phase.state === 'blocked') return 'blocked';
  if (phase.state === 'pending') return 'pending';
  const gates = phase.gates || [];
  if (phase.state === 'current') {
    const blockedByGate = gates.some((gate) => unresolved.has(gate.gate) && /FAIL/i.test(gate.last));
    if (blockedByGate) return 'blocked';
    return phase.id === 'closed'
      && (state?.status === 'accepted_working_view' || state?.status === 'closed_unpublished')
      ? 'done'
      : 'active';
  }
  return gates.some((gate) => gate.fails > 0) ? 'rework' : 'done';
}

/** A translated summary recipe; the client owns the words, the projection owns the numbers. */
function summaryOf(phase, context) {
  const present = (id) => (phase.artifacts || []).some((artifact) => artifact.id === id && artifact.present);
  switch (phase.id) {
    case 'intake':
      return present('frame') ? { key: 'intakeConfirmed' } : { key: 'intakePending' };
    case 'framed':
      return phase.state === 'done' ? { key: 'framedFrozen' } : { key: 'framedPending' };
    case 'basis':
      return context.basis ? { key: 'basisStats', params: context.basis } : { key: 'basisUnknown' };
    case 'simulated':
      return phase.state === 'done' ? { key: 'simulatedDone' } : { key: 'simulatedPending' };
    case 'reviewed': {
      if (phase.state === 'n/a') return null;
      if (!context.verdicts.length) {
        return context.quick ? { key: 'reviewedQuick' } : { key: 'reviewedNone' };
      }
      const distribution = context.distribution;
      return {
        key: 'reviewedStats',
        params: {
          seats: context.verdicts.length,
          support: distribution.support,
          conditional: distribution.conditional,
          oppose: distribution.oppose,
        },
      };
    }
    case 'candidates':
      return phase.state === 'n/a'
        ? null
        : phase.state === 'skipped'
          ? { key: 'candidatesSkipped' }
          : phase.state === 'blocked'
            ? { key: 'candidatesBlocked' }
            : phase.state === 'done'
              ? { key: 'candidatesDone' }
              : { key: 'candidatesPending' };
    case 'validated':
      return phase.state === 'n/a'
        ? null
        : phase.state === 'skipped'
          ? isDirectPevPass(context.pev)
            ? { key: 'validatedDirectOnly' }
            : { key: 'validatedSkipped' }
          : phase.state === 'done'
            ? { key: 'validatedDone' }
            : { key: 'validatedPending' };
    case 'closed':
      return phase.state !== 'pending' && present('final') ? { key: 'closedDelivered' } : { key: 'closedPending' };
    default:
      return { key: 'unknown' };
  }
}

function exceptionOf(phase, state, pev, exhausted = false) {
  if ((state.status === 'blocked' || exhausted) && phase.state === 'blocked') return { key: 'blocked' };
  if (pev && pev.verdict === 'fail') {
    const pevPhase = pev.lane === 'c' ? 'candidates' : 'reviewed';
    if (phase.id === pevPhase) {
      return { key: 'validation', params: { iteration: pev.iteration } };
    }
  }
  if (phase.stage === 'blocked') return { key: 'gate' };
  return null;
}

function readSubagents(state, options) {
  const opts = options && options.sessionsDir !== undefined ? { sessionsDir: options.sessionsDir } : {};
  const fromLogs = listChildSubagents(state?.session_id, opts);
  const byId = new Map(fromLogs.map((entry) => [entry.sessionId, { ...entry, available: true }]));
  for (const item of Array.isArray(state?.subagents) ? state.subagents : []) {
    if (byId.size >= 32) break;
    if (!item || typeof item.sessionId !== 'string' || item.sessionId.trim() === '') continue;
    if (byId.has(item.sessionId)) continue;
    const mode = item.mode === 'one-shot' || item.mode === 'continuable' ? item.mode : 'unknown';
    byId.set(item.sessionId, {
      sessionId: item.sessionId,
      mode,
      role: typeof item.role === 'string' && item.role.trim() !== '' ? item.role : item.sessionId,
      available: hasSessionLog(item.sessionId, opts),
    });
  }
  return [...byId.values()].sort((a, b) => a.sessionId.localeCompare(b.sessionId));
}

/**
 * Build the bounded process document for one run.
 * @param {string} runDir absolute run bundle directory.
 * @param {object} state the parsed state.json.
 * @param {{ sessionsDir?: string | null }} [options] optional test/runtime overrides.
 * @returns {object} the process document; never throws for a readable bundle.
 */
export function buildProcessDetail(runDir, state, options = {}) {
  const errors = [];
  const hitl = parseHitl(runDir, errors);
  const files = caseFiles(runDir);
  const checksText = readBounded(files, path.join(runDir, 'logs/checks.md'), errors);
  const checks = checksText === null ? [] : parseChecks(checksText, errors);
  const { gates, unresolved } = aggregateGates(checks, state);
  const { verdicts, truncated: verdictsTruncated } = readVerdicts(runDir, errors);
  const pev = readPev(runDir, state, errors);
  const artifacts = phaseArtifacts(runDir, state, verdicts, pev, errors);
  const basis = basisSummary(runDir, errors);
  const distribution = verdictDistribution(verdicts);
  const members = safeComparisonSet(runDir, errors);
  const exhausted = safeRetryExhausted(runDir, members, errors);
  const phases = phaseStates(state, hitl, exhausted).map((phase) => {
    const withGates = {
      ...phase,
      artifacts: artifacts[phase.id] ?? [],
      gates: gates.filter((gate) => (PHASE_LOG_GATES[phase.id] ?? []).includes(gate.gate)),
    };
    const stage = stageOf(withGates, state, unresolved, pev);
    return {
      ...withGates,
      stage,
      summary: summaryOf(withGates, { basis, verdicts, distribution, pev, quick: state.run_type === 'quick_review' }),
      exception: exceptionOf({ ...withGates, stage }, state, pev, exhausted),
    };
  });
  const shown = checks.slice(-MAX_CHECKS);
  const checksTruncated = checks.length > MAX_CHECKS;
  return {
    schema: SCHEMA,
    phases,
    gates,
    verdicts,
    pev,
    hitl,
    checks: { total: checks.length, shown: shown.length, rows: shown },
    scope: scopeOf(hitl, state),
    subagents: readSubagents(state, options),
    truncated: checksTruncated || verdictsTruncated || pev.truncated,
    errors,
  };
}
