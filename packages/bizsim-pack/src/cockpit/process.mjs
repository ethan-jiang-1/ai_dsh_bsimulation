import fs from 'node:fs';
import path from 'node:path';

/**
 * Read-only process document for the cockpit. It reads only known bundle files,
 * writes nothing, bounds every list, and reports trouble in `errors[]` instead
 * of throwing.
 */

const SCHEMA = 'bizsim-process/1';
const PHASES = ['intake', 'framed', 'basis', 'simulated', 'reviewed', 'candidates', 'validated', 'closed'];
const MAX_CHECKS = 200;
const MAX_VERDICTS = 12;
const MAX_PEV_DIRS = 50;
const MAX_FILE_BYTES = 1024 * 1024;
const SUMMARY_CHARS = 180;

const PHASE_GATES = {
  intake: ['init', 'check:frame', 'check:record'],
  framed: ['check:frame', 'advance:framed'],
  basis: ['check:basis', 'check:sources', 'check:authorize', 'advance:basis'],
  simulated: ['check:scenario', 'check:assessment', 'advance:simulated'],
  reviewed: ['check:panel', 'check:pev', 'check:review', 'advance:reviewed'],
  candidates: ['check:plan', 'advance:candidates'],
  validated: ['check:final', 'advance:validated'],
  closed: ['check:final', 'check:brief', 'check:record', 'check:trace', 'publish', 'advance:closed'],
};

function exists(file) {
  return fs.existsSync(file);
}

function readBounded(file, errors) {
  try {
    const stat = fs.statSync(file);
    if (stat.size > MAX_FILE_BYTES) {
      errors.push(`${file}: larger than ${MAX_FILE_BYTES} bytes; ignored`);
      return null;
    }
    return fs.readFileSync(file, 'utf8');
  } catch (error) {
    errors.push(`${file}: ${error.message}`);
    return null;
  }
}

/** Parse the append-only checks table into rows; the header and separators are skipped. */
function parseChecks(text, errors) {
  const rows = [];
  for (const line of String(text).split('\n')) {
    const cells = line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
    if (cells.length < 3) continue;
    const [at, gate, result] = cells;
    if (!/^\d{4}-\d{2}-\d{2}T/.test(at)) continue;
    if (!gate || !result) continue;
    rows.push({ at, gate, result });
  }
  if (rows.length === 0) errors.push('logs/checks.md: no readable rows');
  return rows;
}

/** Aggregate attempts per gate name; the last row wins, the counts keep the friction. */
function aggregateGates(rows) {
  const byGate = new Map();
  for (const row of rows) {
    const current = byGate.get(row.gate) ?? { gate: row.gate, attempts: 0, fails: 0, last: null, at: null };
    current.attempts += 1;
    if (/FAIL/i.test(row.result)) current.fails += 1;
    current.last = row.result;
    current.at = row.at;
    byGate.set(row.gate, current);
  }
  return [...byGate.values()];
}

/** Parse the decisions ledger (HITL records), newest last. */
function parseHitl(text) {
  const rows = [];
  for (const line of String(text).split('\n')) {
    const cells = line.trim().split('|').map((cell) => cell.trim());
    if (cells.length < 9) continue;
    const [, id, type, node, option, candidate, owner, status] = cells;
    if (!/^DEC-\d+$/.test(id)) continue;
    rows.push({ id, type, node, option, candidate, owner, status });
  }
  return rows;
}

function readVerdicts(runDir, errors) {
  const dir = path.join(runDir, 'panel/verdicts');
  if (!exists(dir)) return { verdicts: [], truncated: false };
  let names = [];
  try {
    names = fs.readdirSync(dir).filter((name) => name.endsWith('.json')).sort();
  } catch (error) {
    errors.push(`panel/verdicts: ${error.message}`);
    return { verdicts: [], truncated: false };
  }
  const truncated = names.length > MAX_VERDICTS;
  const verdicts = [];
  for (const name of names.slice(0, MAX_VERDICTS)) {
    const text = readBounded(path.join(dir, name), errors);
    if (text === null) continue;
    try {
      const data = JSON.parse(text);
      verdicts.push({
        lens: String(data.lens ?? name.replace(/\.json$/, '')),
        verdict: data.verdict ?? null,
        confidence: data.confidence ?? null,
        dissent: typeof data.dissent_note === 'string' ? data.dissent_note.slice(0, SUMMARY_CHARS) : '',
        risks: Array.isArray(data.top_risks) ? data.top_risks.length : 0,
      });
    } catch (error) {
      errors.push(`panel/verdicts/${name}: ${error.message}`);
    }
  }
  return { verdicts, truncated };
}

function pevIterations(runDir, errors) {
  const dir = path.join(runDir, 'pev/a');
  if (!exists(dir)) return { latest: null, truncated: false };
  let names = [];
  try {
    names = fs.readdirSync(dir).filter((name) => /^iter-\d+$/.test(name));
  } catch (error) {
    errors.push(`pev/a: ${error.message}`);
    return { latest: null, truncated: false };
  }
  const ordered = names.sort((left, right) => Number(left.slice(5)) - Number(right.slice(5)));
  const truncated = ordered.length > MAX_PEV_DIRS;
  return { latest: ordered.length ? ordered[ordered.length - 1] : null, truncated };
}

function readPev(runDir, errors) {
  const { latest, truncated } = pevIterations(runDir, errors);
  if (!latest) return { iteration: null, verdict: null, findings: { total: 0, minor: 0, major: 0, critical: 0 }, items: [], truncated };
  const file = path.join(runDir, 'pev/a', latest, 'VALIDATE.md');
  const text = readBounded(file, errors);
  const items = [];
  let verdict = null;
  if (text !== null) {
    const match = text.match(/validation_verdict:\s*([a-z]+)/i);
    verdict = match ? match[1].toLowerCase() : null;
    for (const line of text.split('\n')) {
      const cells = line.trim().split('|').map((cell) => cell.trim());
      if (cells.length < 5) continue;
      const [, id, severity, location, description] = cells;
      if (!/^F-\d+$/.test(id) || !/^(MINOR|MAJOR|CRITICAL)$/i.test(severity)) continue;
      items.push({
        id,
        severity: severity.toUpperCase(),
        location: location.slice(0, SUMMARY_CHARS),
        summary: (description || location).slice(0, SUMMARY_CHARS),
      });
    }
  }
  const count = (severity) => items.filter((item) => item.severity === severity).length;
  return {
    iteration: latest,
    verdict,
    findings: { total: items.length, minor: count('MINOR'), major: count('MAJOR'), critical: count('CRITICAL') },
    items,
    truncated,
  };
}

function phaseArtifacts(runDir, state, verdicts, pev) {
  const quick = state.run_type === 'quick_review';
  return {
    intake: [{ id: 'frame', present: exists(path.join(runDir, 'frame/GOAL.md')) }],
    framed: [],
    basis: [{ id: 'basis', present: exists(path.join(runDir, 'basis/BASIS.md')) && exists(path.join(runDir, 'basis/basis.json')) }],
    simulated: [
      { id: 'scenario', present: exists(path.join(runDir, 'scenarios/SCENARIOS.md')) },
      { id: 'assessment', present: exists(path.join(runDir, 'assessment/ASSESSMENT.md')) },
    ],
    reviewed: [
      { id: 'panel', present: verdicts.length > 0, na: quick },
      { id: 'pev', present: Boolean(pev.iteration), na: quick },
    ],
    candidates: [],
    validated: [],
    closed: [{ id: 'final', present: exists(path.join(runDir, 'deliverables/FINAL.md')) }],
  };
}

function phaseStates(state, hitl) {
  const current = PHASES.indexOf(state.phase);
  const finalize = hitl.some((row) => row.type === 'review_route' && row.option === 'finalize');
  const quick = state.run_type === 'quick_review';
  return PHASES.map((id, index) => {
    let value = index < current ? 'done' : (index === current ? 'current' : 'pending');
    if (id === 'candidates' || id === 'validated') {
      if (finalize && value !== 'current') value = 'skipped';
      if (quick) value = 'n/a';
    }
    if (value === 'current' && state.status === 'blocked') value = 'blocked';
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

/**
 * Build the bounded process document for one run.
 * @param {string} runDir absolute run bundle directory.
 * @param {object} state the parsed state.json.
 * @returns {object} the process document; never throws for a readable bundle.
 */
export function buildProcessDetail(runDir, state) {
  const errors = [];
  const decisionsText = readBounded(path.join(runDir, 'decisions/DECISIONS.md'), errors);
  const hitl = decisionsText === null ? [] : parseHitl(decisionsText);
  const checksText = readBounded(path.join(runDir, 'logs/checks.md'), errors);
  const checks = checksText === null ? [] : parseChecks(checksText, errors);
  const gates = aggregateGates(checks);
  const { verdicts, truncated: verdictsTruncated } = readVerdicts(runDir, errors);
  const pev = readPev(runDir, errors);
  const artifacts = phaseArtifacts(runDir, state, verdicts, pev);
  const phases = phaseStates(state, hitl).map((phase) => ({
    ...phase,
    artifacts: artifacts[phase.id] ?? [],
    gates: gates.filter((gate) => (PHASE_GATES[phase.id] ?? []).includes(gate.gate)),
  }));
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
    truncated: checksTruncated || verdictsTruncated || pev.truncated,
    errors,
  };
}
