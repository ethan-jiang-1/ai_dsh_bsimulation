import path from 'node:path';
import { exists, read, sectionTable } from '../md.mjs';
import { readState } from '../state.mjs';

const LEVELS = ['sketch', 'draft', 'candidate'];

const TABLES = {
  'Plan At A Glance': { level: 'sketch', columns: ['item', 'statement', 'linked D-ID or assumption'] },
  'Decision Basis': { level: 'sketch', columns: ['claim', 'linked D-ID / assumption', 'review status', 'evidence', 'plan effect', 'validation route'] },
  'Scenario Fit': { level: 'sketch', columns: ['scenario', 'why this path fits', 'key assumption', 'trigger'] },
  'Workstreams': { level: 'draft', columns: ['workstream', 'action / output', 'owner', 'dependency', 'start condition', 'completion condition'] },
  'KPI And Guardrails': { level: 'draft', columns: ['metric', 'role', 'baseline', 'target / decision rule', 'owner', 'cadence'] },
  'Risks, Triggers, And Contingencies': { level: 'draft', columns: ['risk', 'trigger', 'early signal', 'owner', 'response', 'linked D-ID'] },
  'Validation And Open Decisions': { level: 'candidate', columns: ['item', 'type', 'why it matters', 'owner', 'due / checkpoint', 'route if unresolved'] },
  'Execution Readiness Summary': { level: 'candidate', columns: ['check', 'readiness', 'evidence / gap', 'next action'] },
  'Main Bets': { level: 'candidate', columns: ['bet', 'why', 'falsifier', 'owner'] },
  'Cadence And Decision Rights': { level: 'candidate', columns: ['cadence', 'decision', 'owner', 'escalation'] },
  'Dependencies And Preconditions': { level: 'candidate', columns: ['dependency', 'owner', 'needed_by', 'fallback'] },
};

const PLACEHOLDER = /(^|\b)(tbd|todo|as needed|pending|n\/a)(\b|$)/i;

function headerValue(text, key) {
  const match = text.match(new RegExp(`^\\s*-\\s*${key}:\\s*(\\S+)\\s*$`, 'im'));
  return match?.[1] ?? null;
}

function sectionBody(text, heading) {
  const lines = text.split('\n');
  const pattern = new RegExp(`^##\\s+${heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i');
  const start = lines.findIndex((line) => pattern.test(line.trim()));
  if (start < 0) return null;
  const body = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^##\s+/.test(lines[i])) break;
    body.push(lines[i]);
  }
  return body.join('\n').trim();
}

function badCell(value) {
  const text = String(value ?? '').trim();
  if (text === '' || text === '-') return true;
  if (PLACEHOLDER.test(text)) return true;
  if (/^unknown\b/i.test(text)) return !(/\bowner:/i.test(text) && /\broute:/i.test(text));
  return false;
}

function checkTable(text, heading, columns, errors) {
  const table = sectionTable(text, heading);
  if (!table) {
    errors.push(`candidate plan missing ## ${heading}`);
    return;
  }
  for (const column of columns) {
    if (table.headers.indexOf(column.toLowerCase()) < 0) errors.push(`## ${heading} needs a ${column} column`);
  }
  const rows = table.data.filter((cells) => cells.some((cell) => cell !== ''));
  if (rows.length === 0) {
    errors.push(`## ${heading} has no row`);
    return;
  }
  rows.forEach((cells, index) => {
    for (const column of columns) {
      const headerIndex = table.headers.indexOf(column.toLowerCase());
      if (headerIndex < 0) continue;
      if (badCell(cells[headerIndex])) {
        const reason = /^unknown\b/i.test(String(cells[headerIndex] ?? '').trim())
          ? 'unknown needs owner: and route: in'
          : 'empty or placeholder';
        errors.push(`${heading} row ${index + 1} has ${reason} ${column}`);
      }
    }
  });
}

export function checkPlan(runDir) {
  let state;
  try {
    state = readState(runDir);
  } catch (error) {
    return { ok: false, errors: [`state: ${error.message}`] };
  }
  if (state.run_type !== 'decision_review') {
    return { ok: true, errors: [], note: `not_applicable: plan gate is decision_review only (${state.run_type})` };
  }
  const candidate = state.active_candidate;
  if (!candidate) return { ok: false, errors: ['plan gate needs an active candidate; select one first'] };
  const file = path.join(runDir, 'candidates', candidate, 'PLAN.md');
  if (!exists(file)) return { ok: false, errors: [`candidates/${candidate}/PLAN.md is missing`] };

  const errors = [];
  const text = read(file);
  const level = headerValue(text, 'plan_level');
  if (!LEVELS.includes(level)) errors.push(`PLAN.md plan_level ${level ?? 'missing'} is not sketch|draft|candidate`);

  const required = Object.entries(TABLES).filter(([, spec]) => {
    if (!LEVELS.includes(level)) return false;
    if (level === 'sketch') return spec.level === 'sketch';
    if (level === 'draft') return spec.level === 'sketch' || spec.level === 'draft';
    return true;
  });
  for (const [heading, spec] of required) checkTable(text, heading, spec.columns, errors);

  if (LEVELS.includes(level) && level === 'candidate') {
    const objective = sectionBody(text, 'Objective And Boundary');
    if (objective === null) errors.push('candidate plan missing ## Objective And Boundary');
    else if (badCell(objective)) errors.push('## Objective And Boundary is empty or a placeholder');
  }
  return { ok: errors.length === 0, errors };
}
