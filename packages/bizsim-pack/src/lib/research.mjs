import fs from 'node:fs';
import path from 'node:path';
import { decisionRows } from './ledger.mjs';

const PLAN_FILE = 'research/plan.json';
const RESULTS_FILE = 'research/results.json';
const SOURCES_FILE = 'basis/sources.json';

function readJson(file, label) {
  if (!fs.existsSync(file)) throw new Error(`missing ${label}`);
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(`${label}: ${error.message}`);
  }
}

function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

export function readPlan(runDir) {
  return readJson(path.join(runDir, PLAN_FILE), PLAN_FILE);
}

export function writePlan(runDir, plan) {
  writeJson(path.join(runDir, PLAN_FILE), plan);
  const lines = [
    '# Research plan',
    '',
    `- plan_id: ${plan.plan_id}`,
    `- status: ${plan.status}`,
    `- approved_by: ${plan.approved_by ?? 'none'}`,
    `- gap_basis_refs: ${(plan.gap_basis_refs ?? []).join(', ') || 'none'}`,
    '',
    plan.purpose,
    '',
    '| url | purpose |',
    '|---|---|',
    ...(plan.urls ?? []).map((entry) => `| ${entry.url} | ${entry.purpose} |`),
    '',
    `Limits: ${JSON.stringify(plan.limits ?? {})}`,
    '',
    `Output handling: ${plan.output_handling}`,
    '',
  ];
  fs.writeFileSync(path.join(runDir, 'research/RESEARCH_PLAN.md'), lines.join('\n'), 'utf8');
}

export function validatePlan(plan) {
  if (!plan || typeof plan !== 'object' || Array.isArray(plan)) throw new Error('research plan must be a JSON object');
  if (plan.schema !== 1) throw new Error('research plan schema must be 1');
  if (typeof plan.plan_id !== 'string' || !/^[A-Za-z0-9._-]+$/.test(plan.plan_id)) throw new Error('research plan needs a plan_id');
  if (!Array.isArray(plan.gap_basis_refs) || plan.gap_basis_refs.length === 0 || plan.gap_basis_refs.some((id) => !/^B-\d+$/.test(id))) {
    throw new Error('research plan needs gap_basis_refs as B-* ids');
  }
  if (typeof plan.purpose !== 'string' || plan.purpose.trim() === '') throw new Error('research plan needs a purpose');
  if (!Array.isArray(plan.urls) || plan.urls.length === 0) throw new Error('research plan needs at least one exact URL');
  for (const entry of plan.urls) {
    if (!entry || typeof entry.url !== 'string' || !/^https:\/\//.test(entry.url)) throw new Error('research plan URLs must be https');
    if (typeof entry.purpose !== 'string' || entry.purpose.trim() === '') throw new Error(`research plan URL ${entry.url} needs a purpose`);
  }
  if (!plan.limits || typeof plan.limits !== 'object' || Array.isArray(plan.limits)) throw new Error('research plan needs a limits object');
  if (typeof plan.output_handling !== 'string' || plan.output_handling.trim() === '') throw new Error('research plan needs output_handling');
  if (plan.status !== 'draft') throw new Error('a new research plan must start as draft');
  return true;
}

export function readResults(runDir) {
  const file = path.join(runDir, RESULTS_FILE);
  if (!fs.existsSync(file)) return { schema: 1, results: [] };
  return readJson(file, RESULTS_FILE);
}

export function writeResults(runDir, data) {
  writeJson(path.join(runDir, RESULTS_FILE), data);
  const lines = [
    '# Research results',
    '',
    '| source_id | url | retrieved_at | sha256 | license | freshness | quality | note |',
    '|---|---|---|---|---|---|---|---|',
    ...(data.results ?? []).map((row) => `| ${row.source_id} | ${row.url} | ${row.retrieved_at} | ${row.sha256} | ${row.license} | ${row.freshness} | ${row.quality} | ${row.note ?? ''} |`),
    '',
  ];
  fs.writeFileSync(path.join(runDir, 'research/RESULTS.md'), lines.join('\n'), 'utf8');
}

export function readSources(runDir) {
  const file = path.join(runDir, SOURCES_FILE);
  if (!fs.existsSync(file)) throw new Error('missing basis/sources.json');
  return readJson(file, SOURCES_FILE);
}

export function writeSources(runDir, data) {
  writeJson(path.join(runDir, SOURCES_FILE), data);
}

function sourceRow(source) {
  return `| ${source.source_id} | ${source.kind} | ${source.locator} | ${source.owner} | ${source.sha256} | ${source.readiness} | ${source.sensitivity} | ${source.note ?? ''} |`;
}

/** Append one source row to the `## Sources` human table; the JSON is the machine view. */
export function appendSourceRow(runDir, source) {
  const file = path.join(runDir, 'basis/BASIS.md');
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  const start = lines.findIndex((line) => /^##\s+Sources\s*$/i.test(line.trim()));
  if (start < 0) throw new Error('basis/BASIS.md has no ## Sources table');
  let insert = -1;
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^##\s+/.test(lines[i])) break;
    if (lines[i].trim().startsWith('|')) insert = i;
  }
  if (insert < 0) throw new Error('basis/BASIS.md ## Sources has no table');
  lines.splice(insert + 1, 0, sourceRow(source));
  fs.writeFileSync(file, lines.join('\n'), 'utf8');
}

/** Update the human readiness cell for one source (the JSON is updated separately). */
export function updateSourceReadiness(runDir, sourceId, readiness) {
  const file = path.join(runDir, 'basis/BASIS.md');
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  const index = lines.findIndex((line) => new RegExp(`^\\|\\s*${sourceId}\\s*\\|`).test(line.trim()));
  if (index < 0) throw new Error(`source ${sourceId} is missing from ## Sources`);
  const cells = lines[index].trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
  cells[5] = readiness;
  lines[index] = `| ${cells.join(' | ')} |`;
  fs.writeFileSync(file, lines.join('\n'), 'utf8');
}

export function nextSourceId(sources) {
  let highest = 0;
  for (const source of sources ?? []) {
    const match = /^SRC-(\d+)$/.exec(source.source_id ?? '');
    if (match) highest = Math.max(highest, Number(match[1]));
  }
  return `SRC-${highest + 1}`;
}

export function hasDecision(runDir, id) {
  return decisionRows(runDir).some((row) => row.id === id);
}
