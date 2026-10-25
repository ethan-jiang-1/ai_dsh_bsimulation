import fs from 'node:fs';
import path from 'node:path';
import { allowFlags, optionalText, requireDir, requireText } from '../args.mjs';
import { assertAgentPack } from '../../../src/lib/gates/agent-pack.mjs';
import { appendDecision, appendJournal } from '../../../src/lib/ledger.mjs';
import {
  appendSourceRow,
  hasDecision,
  nextSourceId,
  readPlan,
  readResults,
  readSources,
  updateSourceReadiness,
  validatePlan,
  writePlan,
  writeResults,
  writeSources,
} from '../../../src/lib/research.mjs';
import { nowIso, readState } from '../../../src/lib/state.mjs';

function planCommand({ positional, flags }) {
  allowFlags(flags, ['file']);
  const runDir = requireDir(positional[1]);
  assertAgentPack(runDir);
  const file = path.resolve(requireText(flags, 'file'));
  const plan = JSON.parse(fs.readFileSync(file, 'utf8'));
  validatePlan(plan);
  writePlan(runDir, plan);
  process.stdout.write(`wrote research/plan.json (${plan.urls.length} URL(s)); approve it before execution\n`);
  return 0;
}

function approveCommand({ positional, flags }) {
  allowFlags(flags, ['plan', 'owner']);
  const runDir = requireDir(positional[1]);
  const planId = requireText(flags, 'plan');
  const plan = readPlan(runDir);
  if (plan.plan_id !== planId) throw new Error(`research plan is ${plan.plan_id}, not ${planId}`);
  if (plan.status !== 'draft') throw new Error(`research plan is already ${plan.status}`);
  const owner = optionalText(flags, 'owner', 'human');
  const id = appendDecision(runDir, {
    type: 'research_approve',
    option: 'approve',
    owner,
    note: `plan=${plan.plan_id}`,
  });
  plan.status = 'approved';
  plan.approved_by = id;
  plan.approved_at = nowIso();
  writePlan(runDir, plan);
  process.stdout.write(`${id}\n`);
  return 0;
}

function recordCommand({ positional, flags }) {
  allowFlags(flags, ['url', 'sha256', 'retrieved-at', 'license', 'freshness', 'quality', 'note']);
  const runDir = requireDir(positional[1]);
  assertAgentPack(runDir);
  const url = requireText(flags, 'url');
  const sha256 = requireText(flags, 'sha256');
  const retrievedAt = requireText(flags, 'retrieved-at');
  const license = requireText(flags, 'license');
  const freshness = requireText(flags, 'freshness');
  const quality = requireText(flags, 'quality');
  if (!/^https:\/\//.test(url)) throw new Error('research URL must be https');
  if (!/^[a-f0-9]{64}$/.test(sha256)) throw new Error('--sha256 must be 64 lowercase hex');
  if (Number.isNaN(Date.parse(retrievedAt))) throw new Error('--retrieved-at must be an ISO-8601 timestamp');
  const plan = readPlan(runDir);
  if (plan.status !== 'approved') throw new Error('research plan is not approved');
  if (!(plan.urls ?? []).some((entry) => entry.url === url)) throw new Error(`URL ${url} is not in the approved plan`);
  const state = readState(runDir);
  if (!['intake', 'framed', 'basis'].includes(state.phase)) {
    throw new Error(`research record is pre-simulation (intake|framed|basis); current: ${state.phase}`);
  }

  const sources = readSources(runDir);
  const sourceId = nextSourceId(sources.sources);
  const results = readResults(runDir);
  const note = optionalText(flags, 'note', '');
  results.results.push({ source_id: sourceId, url, retrieved_at: retrievedAt, sha256, license, freshness, quality, note });
  writeResults(runDir, results);
  const source = {
    source_id: sourceId,
    kind: 'url',
    locator: url,
    owner: 'lead',
    sha256,
    readiness: 'reference_only',
    sensitivity: 'public',
    note: `research ${plan.plan_id}; license ${license}; freshness ${freshness}; quality ${quality}`,
  };
  sources.sources.push(source);
  writeSources(runDir, sources);
  appendSourceRow(runDir, source);
  process.stdout.write(`${sourceId}\n`);
  return 0;
}

function acceptCommand({ positional, flags }) {
  allowFlags(flags, ['source', 'reviewer']);
  const runDir = requireDir(positional[1]);
  assertAgentPack(runDir);
  const sourceId = requireText(flags, 'source');
  const reviewer = requireText(flags, 'reviewer');
  if (!/^DEC-\d+$/.test(reviewer)) throw new Error('--reviewer must be a DEC-* id');
  const state = readState(runDir);
  if (state.phase !== 'reviewed') throw new Error(`research accept is an H1 review at reviewed (current: ${state.phase})`);
  if (!hasDecision(runDir, reviewer)) throw new Error(`reviewer ${reviewer} is not in decisions/DECISIONS.md`);
  const sources = readSources(runDir);
  const source = (sources.sources ?? []).find((entry) => entry.source_id === sourceId);
  if (!source) throw new Error(`source ${sourceId} is not in basis/sources.json`);
  if (source.kind !== 'url') throw new Error(`source ${sourceId} is not a captured URL`);
  source.readiness = 'evidence_ready';
  source.reviewed_by = reviewer;
  writeSources(runDir, sources);
  updateSourceReadiness(runDir, sourceId, 'evidence_ready');
  appendJournal(runDir, 'lead', `Research source ${sourceId} accepted by ${reviewer}`);
  process.stdout.write(`${sourceId} -> evidence_ready (${reviewer})\n`);
  return 0;
}

const SUBCOMMANDS = {
  plan: planCommand,
  approve: approveCommand,
  record: recordCommand,
  accept: acceptCommand,
};

export const research = {
  usage: 'bsim research <plan|approve|record|accept> <runDir> ...',
  run({ positional, flags }) {
    const sub = positional[1];
    if (!sub || !SUBCOMMANDS[sub]) {
      throw new Error(`unknown research subcommand: ${sub ?? '(none)'}; expected plan|approve|record|accept`);
    }
    return SUBCOMMANDS[sub]({ positional: positional.slice(1), flags });
  },
};
