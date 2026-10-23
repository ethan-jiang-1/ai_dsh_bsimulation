import fs from 'node:fs';
import path from 'node:path';
import { exists, read } from '../lib/md.mjs';
import { latestDecision, pendingBlockRequest } from '../lib/ledger.mjs';
import { readState } from '../lib/state.mjs';
import { phaseGates } from '../lib/check.mjs';
import { briefStatus } from '../lib/brief.mjs';

function tableRows(file, pattern) {
  if (!exists(file)) return 0;
  return read(file).split('\n').filter((line) => pattern.test(line.trim())).length;
}

function sourceIds(runDir) {
  const file = path.join(runDir, 'basis/sources.json');
  if (!exists(file)) return [];
  try {
    const data = JSON.parse(read(file));
    return (data.sources ?? []).map((source) => source.source_id).filter(Boolean);
  } catch {
    return null;
  }
}

function hasIteration(dir) {
  if (!exists(dir)) return false;
  return fs.readdirSync(dir).some((name) => /^iter-\d+$/.test(name));
}

function hasVerdict(dir) {
  if (!exists(dir)) return false;
  return fs.readdirSync(dir).some((name) => name.endsWith('.json'));
}

function processEvidence(runDir, state) {
  return [
    { id: 'basis', state: exists(path.join(runDir, 'basis/BASIS.md')) && exists(path.join(runDir, 'basis/basis.json')) ? 'ran' : 'missing' },
    { id: 'scenario', state: exists(path.join(runDir, 'scenarios/SCENARIOS.md')) ? 'ran' : 'missing' },
    { id: 'assessment', state: exists(path.join(runDir, 'assessment/ASSESSMENT.md')) ? 'ran' : 'missing' },
    { id: 'panel', state: state.run_type === 'quick_review' ? 'n/a' : hasVerdict(path.join(runDir, 'panel/verdicts')) ? 'ran' : 'missing' },
    { id: 'pev-a', state: state.run_type === 'quick_review' ? 'n/a' : hasIteration(path.join(runDir, 'pev/a')) ? 'ran' : 'missing' },
  ];
}

function processLevel(runType) {
  if (runType === 'quick_review') return 'quick';
  if (runType === 'stress_test') return 'stress';
  return 'decision';
}

function pendingHitl(runDir, state) {
  const phase = state.phase;
  if (phase === 'intake' && !latestDecision(runDir, 'frame_run')) {
    return { type: 'frame_run', phase, options: 'confirm|revise|stop' };
  }
  if (phase === 'framed' && !latestDecision(runDir, 'basis_authorize')) {
    return { type: 'basis_authorize', phase, options: 'approve|revise|stop' };
  }
  if (phase === 'candidates' && !latestDecision(runDir, 'candidate_selection')) {
    return { type: 'candidate_selection', phase, options: 'select|build_alternatives|revise' };
  }
  if (phase === 'reviewed' && !latestDecision(runDir, 'review_route')) {
    return { type: 'review_route', phase, options: 'finalize|candidates|stop' };
  }
  if ((phase === 'reviewed' || phase === 'validated') && !latestDecision(runDir, 'candidate_disposition', ['reviewed', 'validated'])) {
    return { type: 'candidate_disposition', phase, options: 'adopt|revise|alternative|reject' };
  }
  return null;
}

function refusal(runDir, state) {
  const block = pendingBlockRequest(runDir);
  if (block) return ['block requested: a human must record block_disposition'];
  const route = latestDecision(runDir, 'review_route');
  if (route?.option === 'stop') return ['review_route: stop'];
  return [];
}

/** True when a directory is a run bundle the projection may read. */
export function isRunDir(runDir) {
  if (typeof runDir !== 'string' || !path.isAbsolute(runDir)) return false;
  try {
    return fs.statSync(runDir).isDirectory()
      && fs.existsSync(path.join(runDir, 'state.json'))
      && fs.existsSync(path.join(runDir, 'RUN_RECORD.md'));
  } catch {
    return false;
  }
}

/**
 * Read-only v2 projection: the brief plus the evidence around it. It reads only
 * known bundle files, writes nothing, and never scans a runs root.
 */
export function buildProjection(runDir) {
  if (!isRunDir(runDir)) throw new Error('not a BizSim run bundle (state.json and RUN_RECORD.md required)');
  const state = readState(runDir);
  const status = briefStatus(runDir);
  const readiness = status.readiness;
  const brief = readiness.state === 'legacy' ? null : status.brief;
  const errors = status.errors.filter((error) => /^assessment\/DECISION\.json:|^state:/.test(error));
  const sources = sourceIds(runDir);
  if (sources === null) errors.push('basis/sources.json: unreadable or malformed');
  const record = latestDecision(runDir, 'candidate_disposition', ['reviewed', 'validated', 'closed']);
  const hitl = pendingHitl(runDir, state);
  return {
    run: {
      id: state.run_id,
      path: path.resolve(runDir),
      type: state.run_type,
      iteration: state.iteration,
      schema: state.run_schema_version ?? null,
      updated_at: state.updated_at,
      as_of: state.updated_at,
    },
    readiness,
    brief,
    missing: readiness.missing,
    process: {
      level: processLevel(state.run_type),
      steps: processEvidence(runDir, state),
      refusals: refusal(runDir, state),
      gates: phaseGates(state.run_type, state.phase),
      conditions: brief?.instrument?.validation?.conditions ?? [],
    },
    ask: {
      question: brief?.ask?.question ?? null,
      options: brief?.ask?.options ?? [],
      recommended: brief?.ask?.recommended ?? null,
      hitl,
      recorded: record ? { option: record.option, owner: record.owner, note: record.note } : null,
    },
    provenance: {
      source_digest: brief?.provenance?.source_basis_digest ?? null,
      sources: sources ?? [],
      reviewed_by: record?.owner ?? null,
      as_of: state.updated_at,
    },
    audit: {
      dids: tableRows(path.join(runDir, 'assessment/DECISIONS.md'), /^\|\s*D-\d+\s*\|/),
      sources: sources?.length ?? 0,
      decisions: tableRows(path.join(runDir, 'decisions/DECISIONS.md'), /^\|\s*DEC-\d+\s*\|/),
      checks: tableRows(path.join(runDir, 'logs/checks.md'), /^\|/),
    },
    final: { path: 'deliverables/FINAL.md', exists: exists(path.join(runDir, 'deliverables/FINAL.md')) },
    legacy: readiness.state === 'legacy',
    errors,
  };
}
