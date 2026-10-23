import fs from 'node:fs';
import path from 'node:path';
import { exists, read, sectionTable } from '../lib/md.mjs';
import { hasDecisionType, latestDecision, pendingBlockRequest } from '../lib/ledger.mjs';
import { readState } from '../lib/state.mjs';

function basisSummary(runDir) {
  const file = path.join(runDir, 'basis/basis.json');
  if (!exists(file)) return { total: 0, gaps: 0, decision_critical: 0 };
  const items = JSON.parse(read(file)).items ?? [];
  const gaps = items.filter((item) => ['missing', 'conflicting', 'unsupported'].includes(item.status));
  return {
    total: items.length,
    gaps: gaps.length,
    decision_critical: gaps.filter((item) => item.materiality === 'decision_critical').length,
  };
}

function scenarioNames(runDir) {
  const file = path.join(runDir, 'scenarios/SCENARIOS.md');
  if (!exists(file)) return [];
  const table = sectionTable(read(file), 'Scenario Matrix');
  if (!table) return [];
  const index = table.headers.indexOf('scenario');
  if (index < 0) return [];
  return table.data
    .filter((cells) => cells.some((cell) => cell !== ''))
    .map((cells) => String(cells[index] ?? '').replace(/\*/g, '').trim())
    .filter(Boolean);
}

function panelSummary(runDir) {
  const file = path.join(runDir, 'panel/PANEL.md');
  if (!exists(file)) return { status: 'missing', consensus: null, dissent: null };
  const text = read(file);
  const consensus = /Consensus:\s*(.*?)(?=\s+Dissent:|$)/im.exec(text)?.[1]?.trim() ?? null;
  const dissent = /Dissent:\s*(.*)$/im.exec(text)?.[1]?.trim() ?? null;
  return { status: consensus || dissent ? 'recorded' : 'missing', consensus, dissent };
}

function pendingHitl(runDir, state) {
  const phase = state.phase;
  if (phase === 'intake' && !hasDecisionType(runDir, 'frame_run')) {
    return { type: 'frame_run', phase, options: 'confirm|revise|stop' };
  }
  if (phase === 'framed' && !hasDecisionType(runDir, 'basis_authorize')) {
    return { type: 'basis_authorize', phase, options: 'approve|revise|stop' };
  }
  if (phase === 'candidates' && !latestDecision(runDir, 'candidate_selection')) {
    return { type: 'candidate_selection', phase, options: 'select|build_alternatives|revise' };
  }
  if (phase === 'reviewed' && !hasDecisionType(runDir, 'review_route')) {
    return { type: 'review_route', phase, options: 'finalize|candidates|stop' };
  }
  if ((phase === 'reviewed' || phase === 'validated') && !latestDecision(runDir, 'candidate_disposition', ['reviewed', 'validated'])) {
    return { type: 'candidate_disposition', phase, options: 'adopt|revise|alternative|reject' };
  }
  return null;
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
 * Read-only run projection for the cockpit. It reads only known bundle files and
 * never writes; the host route and client tab share this single shape.
 */
export function buildProjection(runDir) {
  if (!isRunDir(runDir)) throw new Error('not a BizSim run bundle (state.json and RUN_RECORD.md required)');
  const state = readState(runDir);
  const request = pendingBlockRequest(runDir);
  return {
    run_id: state.run_id,
    run_path: path.resolve(runDir),
    run_type: state.run_type,
    phase: state.phase,
    status: state.status,
    iteration: state.iteration,
    schema_version: state.run_schema_version ?? null,
    basis: basisSummary(runDir),
    scenarios: scenarioNames(runDir),
    panel: panelSummary(runDir),
    pending_hitl: pendingHitl(runDir, state),
    blocked: request ? { requested: true, text: request } : { requested: false, text: null },
    final: {
      path: 'deliverables/FINAL.md',
      exists: exists(path.join(runDir, 'deliverables/FINAL.md')),
    },
  };
}
