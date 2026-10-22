import fs from 'node:fs';
import path from 'node:path';
import { readState, sha256 } from './state.mjs';
import { describeSessionLookup, summarizeSessionLog } from './session-log.mjs';
import { basisDigest } from './run.mjs';

function exists(p) {
  return fs.existsSync(p);
}

function read(p) {
  return fs.readFileSync(p, 'utf8');
}

function has(text, needle) {
  return text.toLowerCase().includes(needle.toLowerCase());
}

/** Read the first Markdown table under a `## <heading>` section. */
function sectionTable(text, heading) {
  const lines = text.split('\n');
  const pattern = new RegExp(`^##\\s+${heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i');
  const start = lines.findIndex((line) => pattern.test(line.trim()));
  if (start < 0) return null;
  let index = start + 1;
  while (index < lines.length && !lines[index].trim().startsWith('|')) {
    if (/^##\s+/.test(lines[index].trim())) return null;
    index += 1;
  }
  const tableLines = [];
  while (index < lines.length && lines[index].trim().startsWith('|')) {
    tableLines.push(lines[index].trim());
    index += 1;
  }
  if (tableLines.length < 2) return null;
  const cells = (line) => line.replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
  return {
    headers: cells(tableLines[0]).map((cell) => cell.toLowerCase()),
    data: tableLines.slice(1).filter((line) => !/^\|[\s:|-]+\|$/.test(line)).map(cells),
  };
}

function columnIndex(headers, ...needles) {
  return headers.findIndex((header) => needles.every((needle) => header.includes(needle)));
}

export const GATES = ['structure', 'basis', 'assessment', 'scenario', 'panel', 'pev', 'final', 'trace', 'all', 'full'];

const PANEL_RUN_TYPES = ['stress_test', 'decision_review'];

const PHASE_GATES = {
  intake: [],
  framed: [],
  basis: [],
  simulated: ['basis'],
  reviewed: ['structure', 'assessment', 'scenario'],
  candidates: [],
  validated: ['structure', 'pev'],
  closed: ['structure', 'final'],
};

/** Gates a run must pass to enter `target`, derived from its run type. */
export function phaseGates(runType, target) {
  const gates = [...(PHASE_GATES[target] ?? [])];
  if ((target === 'reviewed' || target === 'closed') && PANEL_RUN_TYPES.includes(runType)) {
    gates.push('panel', 'pev');
  }
  return gates;
}

/** Evaluate a gate set; every error names the gate that produced it. */
export function runGates(runDir, gates) {
  const parts = gates.map((name) => ({ name, ...runGate(runDir, name) }));
  return {
    ok: parts.every((part) => part.ok),
    errors: parts.flatMap((part) => part.errors.map((error) => `${part.name}: ${error}`)),
    parts,
  };
}

export function checkStructure(runDir) {
  const errors = [];
  const required = [
    'state.json',
    'RUN.md',
    'AGENTS.md',
    'NODES.md',
    'method-library.md',
    'question-patterns.md',
    'bin/bsim',
    'CURRENT.md',
    'input/BP.md',
    'basis/BASIS.md',
    'scenarios/SCENARIOS.md',
    'assessment/ASSESSMENT.md',
    'assessment/DECISIONS.md',
    'decisions/DECISIONS.md',
    'human/FEEDBACK.md',
    'logs/checks.md',
    'journal.md',
    'panel/RUBRIC.md',
    'panel/brief.md',
  ];
  for (const rel of required) {
    if (!exists(path.join(runDir, rel))) errors.push(`missing ${rel}`);
  }
  let state = null;
  try {
    state = readState(runDir);
  } catch (error) {
    errors.push(`state: ${error.message}`);
  }
  if (state) {
    const bp = path.join(runDir, 'input/BP.md');
    if (exists(bp)) {
      const actual = sha256(read(bp));
      if (actual !== state.bp_sha256) errors.push('input/BP.md does not match bp_sha256');
    }
    const current = path.join(runDir, 'CURRENT.md');
    if (exists(current) && !has(read(current), `- phase: ${state.phase}`)) {
      errors.push('CURRENT.md is not derived from state.json (phase mismatch)');
    }
    const final = path.join(runDir, 'deliverables/FINAL.md');
    if (exists(final) && state.phase !== 'closed') {
      errors.push('deliverables/FINAL.md exists before closed');
    }
    const frozenPhases = ['simulated', 'reviewed', 'candidates', 'validated', 'closed'];
    if (frozenPhases.includes(state.phase)) {
      const basis = path.join(runDir, 'basis/BASIS.md');
      const json = path.join(runDir, 'basis/basis.json');
      if (!exists(basis) || !exists(json)) {
        errors.push('Basis files missing after freeze');
      } else if (!state.basis_digest) {
        errors.push('basis_digest missing after simulated');
      } else if (basisDigest(runDir) !== state.basis_digest) {
        errors.push('Basis changed after freeze (basis_digest mismatch)');
      }
    }
  }
  return { ok: errors.length === 0, errors };
}

export function checkBasis(runDir) {
  const errors = [];
  const basis = path.join(runDir, 'basis/BASIS.md');
  if (!exists(basis)) return { ok: false, errors: ['missing basis/BASIS.md'] };
  const text = read(basis);
  if (!has(text, '## Basis Items')) errors.push('missing ## Basis Items');
  if (!has(text, 'basis_id')) errors.push('missing basis_id column');
  if (!/\|\s*B-\d+/.test(text)) errors.push('no B-* row');
  if (!has(text, '## Readiness Summary')) errors.push('missing ## Readiness Summary');
  const json = path.join(runDir, 'basis/basis.json');
  if (!exists(json)) {
    errors.push('missing basis/basis.json');
  } else {
    try {
      const data = JSON.parse(read(json));
      if (!Array.isArray(data.items)) errors.push('basis.json items must be an array');
    } catch (error) {
      errors.push(`basis.json: ${error.message}`);
    }
  }
  return { ok: errors.length === 0, errors };
}

export function checkAssessment(runDir) {
  const errors = [];
  const assessment = path.join(runDir, 'assessment/ASSESSMENT.md');
  if (!exists(assessment)) return { ok: false, errors: ['missing assessment/ASSESSMENT.md'] };
  const text = read(assessment);
  if (!has(text, '## Core conclusion')) errors.push('missing ## Core conclusion');
  if (!has(text, '## Human decisions needed')) errors.push('missing ## Human decisions needed');
  const decisions = path.join(runDir, 'assessment/DECISIONS.md');
  if (!exists(decisions)) {
    errors.push('missing assessment/DECISIONS.md');
  } else if (!/\|\s*D-\d+/.test(read(decisions))) {
    errors.push('assessment/DECISIONS.md has no D-* row');
  }
  return { ok: errors.length === 0, errors };
}

export function checkScenario(runDir) {
  const errors = [];
  const file = path.join(runDir, 'scenarios/SCENARIOS.md');
  if (!exists(file)) return { ok: false, errors: ['missing scenarios/SCENARIOS.md'] };
  const text = read(file);

  const drivers = sectionTable(text, 'Driver Tree');
  if (!drivers) {
    errors.push('missing ## Driver Tree table');
  } else {
    const idCol = columnIndex(drivers.headers, 'driver_id');
    const formulaCol = columnIndex(drivers.headers, 'formula');
    const refsCol = columnIndex(drivers.headers, 'input_basis_refs');
    if (formulaCol < 0 || refsCol < 0) {
      errors.push('Driver Tree needs formula and input_basis_refs columns');
    } else {
      const rows = drivers.data.filter((row) => row.some((cell) => cell !== ''));
      if (rows.length === 0) errors.push('Driver Tree has no driver rows');
      for (const row of rows) {
        const name = idCol >= 0 && row[idCol] ? row[idCol] : '?';
        if (!row[formulaCol]) errors.push(`driver ${name} has no formula`);
        if (!/B-\d+/.test(row[refsCol] ?? '')) errors.push(`driver ${name} has no B-* basis ref`);
      }
    }
  }

  const matrix = sectionTable(text, 'Scenario Matrix');
  if (!matrix) {
    errors.push('missing ## Scenario Matrix table');
  } else {
    const scenarioCol = columnIndex(matrix.headers, 'scenario');
    const triggerCol = columnIndex(matrix.headers, 'trigger');
    const ownerCol = columnIndex(matrix.headers, 'human_owner');
    if (scenarioCol < 0 || triggerCol < 0 || ownerCol < 0) {
      errors.push('Scenario Matrix needs scenario, trigger, and human_owner columns');
    } else {
      const rows = matrix.data.filter((row) => row.some((cell) => cell !== ''));
      const names = rows.map((row) => (row[scenarioCol] ?? '').replace(/\*/g, '').trim().toLowerCase());
      if (!names.includes('base')) errors.push('Scenario Matrix has no base row');
      if (rows.length < 2) errors.push('Scenario Matrix needs base plus one alternative');
      rows.forEach((row, index) => {
        const name = names[index] || `row ${index + 1}`;
        if (!row[triggerCol]) errors.push(`scenario ${name} has no trigger`);
        if (!row[ownerCol]) errors.push(`scenario ${name} has no human_owner`);
      });
    }
  }
  return { ok: errors.length === 0, errors };
}

export function checkPanel(runDir) {
  const errors = [];
  for (const rel of ['panel/RUBRIC.md', 'panel/brief.md', 'panel/PANEL.md']) {
    if (!exists(path.join(runDir, rel))) errors.push(`missing ${rel}`);
  }
  const dir = path.join(runDir, 'panel/verdicts');
  if (!exists(dir)) {
    errors.push('missing panel/verdicts/');
  } else {
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
    if (files.length < 3) errors.push(`panel needs >=3 verdicts, found ${files.length}`);
    for (const file of files) {
      const p = path.join(dir, file);
      try {
        const v = JSON.parse(read(p));
        for (const key of ['verdict', 'confidence', 'top_strengths', 'top_risks', 'must_answer', 'kill_criteria', 'basis_refs']) {
          if (!(key in v)) errors.push(`${file} missing ${key}`);
        }
      } catch (error) {
        errors.push(`${file}: ${error.message}`);
      }
    }
  }
  return { ok: errors.length === 0, errors };
}

export function checkPev(runDir) {
  const errors = [];
  const lanes = [path.join(runDir, 'pev/a')];
  const candidatesRoot = path.join(runDir, 'candidates');
  if (exists(candidatesRoot)) {
    for (const entry of fs.readdirSync(candidatesRoot)) {
      const candidateDir = path.join(candidatesRoot, entry);
      if (!fs.statSync(candidateDir).isDirectory()) continue;
      const lane = path.join(candidateDir, 'pev/c');
      if (exists(lane)) lanes.push(lane);
    }
  }
  let checked = 0;
  for (const lane of lanes) {
    if (!exists(lane)) continue;
    const iters = fs.readdirSync(lane).filter((d) => d.startsWith('iter-'));
    if (iters.length === 0) continue;
    checked += 1;
    const iter = path.join(lane, iters.sort().at(-1));
    for (const file of ['PLAN.md', 'EXECUTE.md', 'VALIDATE.md', 'DISPOSITION.md']) {
      if (!exists(path.join(iter, file))) errors.push(`missing ${path.relative(runDir, path.join(iter, file))}`);
    }
    const validate = path.join(iter, 'VALIDATE.md');
    if (exists(validate)) {
      const text = read(validate);
      if (!has(text, 'validation_verdict')) {
        errors.push(`${path.relative(runDir, validate)} missing validation_verdict`);
      } else if (!/validation_verdict:\s*pass\b/i.test(text)) {
        errors.push(`${path.relative(runDir, validate)} validation_verdict is not pass`);
      }
    }
  }
  if (checked === 0) errors.push('no PEV lane with iter-* (expected PEV-A or PEV-C)');
  return { ok: errors.length === 0, errors };
}

export function checkFinal(runDir) {
  const errors = [];
  const final = path.join(runDir, 'deliverables/FINAL.md');
  if (!exists(final)) return { ok: false, errors: ['missing deliverables/FINAL.md'] };
  const text = read(final);
  const sections = [
    'One-minute summary',
    'Decision question',
    'BP basis and fragile assumptions',
    'Scenario table',
    'Key judgments',
    'Expert panel',
    'Red team',
    'Risks and triggers',
    '90-day actions',
    'Evidence map',
    'Human decision record',
    'Open gaps',
  ];
  for (const section of sections) {
    if (!has(text, section)) errors.push(`FINAL missing section: ${section}`);
  }
  if (/\b(TBD|TODO)\b/i.test(text)) errors.push('FINAL contains TBD/TODO');
  const decisions = path.join(runDir, 'decisions/DECISIONS.md');
  if (!exists(decisions) || !/\|\s*DEC-\d+/.test(read(decisions))) {
    errors.push('decisions/DECISIONS.md has no human decision row');
  }
  return { ok: errors.length === 0, errors };
}


export function checkTrace(runDir) {
  const errors = [];
  let state = null;
  try {
    state = readState(runDir);
  } catch (error) {
    return { ok: false, errors: [`state: ${error.message}`] };
  }
  if (!state.session_id) {
    errors.push('session_id not linked; run bsim session <run> --id <sessionId>');
  } else {
    const lookup = describeSessionLookup(state.session_id);
    if (!lookup.home) {
      errors.push(`DSH_HOME is unset; cannot resolve session ${state.session_id}`);
    } else if (!lookup.dir) {
      errors.push(
        `session log not found for ${state.session_id}: no directory under ${lookup.sessions} (DSH_HOME=${lookup.home}); set DSH_HOME to the home that ran this session`,
      );
    } else if (!lookup.log) {
      errors.push(`session log not found for ${state.session_id}: ${lookup.dir} has no session.v4.jsonl[.zstd]`);
    } else {
      try {
        const summary = summarizeSessionLog(lookup.log);
        if (summary.agentPreset !== 'lead') {
          errors.push(`session preset ${summary.agentPreset ?? 'missing'}, expected lead`);
        }
        if (!/BizSim|推演主编|商业推演/.test(summary.systemText)) {
          errors.push('system message does not contain the BizSim Lead persona');
        }
        if (!summary.assistantText.trim()) errors.push('session has no assistant message');
        if (!summary.turnEnded) errors.push('session has no turn/end');
        const names = summary.tools.map((tool) => (typeof tool === 'string' ? tool : tool.name)).filter(Boolean);
        for (const tool of ['ask_user_question', 'present', 'spawn_teammate']) {
          if (!names.includes(tool)) errors.push(`lead tool face missing: ${tool}`);
        }
      } catch (error) {
        errors.push(`session log unreadable: ${error.message}`);
      }
    }
  }
  if (!exists(path.join(runDir, 'human/FEEDBACK.md'))) errors.push('missing human/FEEDBACK.md');
  return { ok: errors.length === 0, errors };
}

export function runGate(runDir, gate) {
  const checks = {
    structure: checkStructure,
    basis: checkBasis,
    assessment: checkAssessment,
    scenario: checkScenario,
    panel: checkPanel,
    pev: checkPev,
    final: checkFinal,
    trace: checkTrace,
  };
  if (gate === 'all') {
    const parts = ['structure', 'basis', 'assessment'].map((name) => ({ name, ...checks[name](runDir) }));
    return { gate, ok: parts.every((p) => p.ok), errors: parts.flatMap((p) => p.errors.map((e) => `${p.name}: ${e}`)) };
  }
  if (gate === 'full') {
    const parts = Object.keys(checks).map((name) => ({ name, ...checks[name](runDir) }));
    return { gate, ok: parts.every((p) => p.ok), errors: parts.flatMap((p) => p.errors.map((e) => `${p.name}: ${e}`)) };
  }
  if (!checks[gate]) throw new Error(`unknown gate: ${gate}`);
  return { gate, ...checks[gate](runDir) };
}
