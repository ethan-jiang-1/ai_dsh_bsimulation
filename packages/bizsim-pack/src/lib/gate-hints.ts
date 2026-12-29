/**
 * Single-owner repair hint derivation for `bizsim_check` failures (`T-034`).
 * Every enum, column, and section reference is imported directly from its gate
 * owner — zero shadow schemas.
 */
import {
  CONFIDENCES,
  CRUX_STATUSES,
  EFFECT_KINDS,
  RECOMMENDATIONS,
  ROUTE_KINDS,
  SEVERITIES,
} from './brief-core.ts'
import type { NamedGateResult } from './check.ts'
import {
  BASIS_SECTIONS,
  MATERIALITIES,
  REQUIRED_COLUMNS,
  ROLES,
  STATUSES,
  USE_MODES,
  V13_REQUIRED_COLUMNS,
} from './gates/basis.ts'
import { V9_FINAL_SECTIONS } from './gates/final.ts'
import { FRAME_POSTURE_SECTION, FRAME_SECTIONS, FRAME_TABLES } from './gates/frame.ts'
import { PANEL_REPORTS, PANEL_VERDICTS, VERDICT_KEYS } from './gates/panel.ts'
import { TABLES as PLAN_TABLES } from './gates/plan.ts'
import {
  COVERAGE_COLUMNS,
  COVERAGE_REQUIREMENTS,
  COVERAGE_STATES,
  SOURCE_COLUMNS,
  SOURCE_KINDS,
  SOURCE_READINESS,
  SOURCE_SENSITIVITY,
} from './gates/sources.ts'
import { POSTURE_VALUES } from './posture.ts'
import { getNodeSimulationMethod, hasNodeSimulationMethod } from './methods/registry.ts'
import { DECISION_OPTIONS } from '../shared/contracts.ts'

/** Maximum repair hints returned by one `bizsim_check` invocation. */
export const MAX_GATE_HINTS = 5

/** One-line human rendering of a repair hint for the default `bsim check` text output. */
export function formatGateHint(hint: GateRepairHint): string {
  const allowed = hint.allowed_values !== undefined && hint.allowed_values.length > 0
    ? ` [allowed: ${hint.allowed_values.join(', ')}]`
    : ''
  const command = hint.command !== undefined && hint.command !== '' ? ` (run: ${hint.command})` : ''
  return `${hint.file} :: ${hint.section_or_key}${allowed}${command}`
}

/** One compact, constant-derived repair coordinate for a failed gate. */
export interface GateRepairHint {
  readonly file: string
  readonly section_or_key: string
  readonly allowed_values?: readonly string[] | undefined
  readonly command?: string | undefined
}

interface HintRule {
  readonly match: RegExp
  readonly hint: GateRepairHint
}

const BASIS_HINT_RULES: readonly HintRule[] = [
  {
    match: /\b(?:role|materiality|use_mode|status)\b/i,
    hint: {
      file: 'basis/basis.json',
      section_or_key: 'items[].{role,materiality,use_mode,status}',
      allowed_values: [...ROLES, ...MATERIALITIES, ...USE_MODES, ...STATUSES],
      command: './bin/bsim basis <run> --write',
    },
  },
  {
    match: /\b(?:Basis Items|column|!=|value|unit|time_scope)\b/i,
    hint: {
      file: 'basis/BASIS.md',
      section_or_key: `## ${BASIS_SECTIONS[1]} (${[...REQUIRED_COLUMNS, ...V13_REQUIRED_COLUMNS].join('|')})`,
      command: './bin/bsim basis <run> --write',
    },
  },
  {
    match: /\bframe_ref\b/i,
    hint: {
      file: 'basis/basis.json',
      section_or_key: 'items[].frame_ref (FC-* / DP-* from frame/GOAL.md for constraint/decision_preference only)',
      command: './bin/bsim check <run> --gate basis',
    },
  },
  {
    match: /\b(?:Readiness Summary|route_or_revisit|missing basis\/basis\.json)\b/i,
    hint: {
      file: 'basis/BASIS.md',
      section_or_key: `## ${BASIS_SECTIONS[0]} / ## ${BASIS_SECTIONS[1]}`,
      command: './bin/bsim basis <run> --write',
    },
  },
]

const SOURCES_HINT_RULES: readonly HintRule[] = [
  {
    match: /\b(?:kind|readiness|sensitivity|secret)\b/i,
    hint: {
      file: 'basis/sources.json',
      section_or_key: `sources[].{${SOURCE_COLUMNS.join(',')}}`,
      allowed_values: [...SOURCE_KINDS, ...SOURCE_READINESS, ...SOURCE_SENSITIVITY],
      command: './bin/bsim check <run> --gate sources',
    },
  },
  {
    match: /\b(?:Coverage|manifest\.json|omittedFromBp)\b/i,
    hint: {
      file: 'basis/BASIS.md',
      section_or_key: `## Coverage (${COVERAGE_COLUMNS.join('|')})`,
      allowed_values: [...COVERAGE_REQUIREMENTS, ...COVERAGE_STATES],
      command: './bin/bsim check <run> --gate sources',
    },
  },
  {
    match: /\b(?:SRC-1|bp_sha256|source_ref|## Sources)\b/i,
    hint: {
      file: 'basis/sources.json',
      section_or_key: 'SRC-1 / ## Sources',
      command: './bin/bsim check <run> --gate sources',
    },
  },
  {
    match: /\bschema\b/i,
    hint: {
      file: 'basis/sources.json',
      section_or_key: 'schema (top-level; number 1, not schema_version)',
      command: './bin/bsim check <run> --gate sources',
    },
  },
]

const FRAME_HINT_RULES: readonly HintRule[] = [
  {
    match: /\b(?:Run posture|family|evidence|output|posture)\b/i,
    hint: {
      file: 'frame/GOAL.md',
      section_or_key: `## ${FRAME_POSTURE_SECTION}`,
      allowed_values: [
        ...(POSTURE_VALUES.family ?? []),
        ...(POSTURE_VALUES.evidence ?? []),
        ...(POSTURE_VALUES.output ?? []),
      ],
      command: './bin/bsim check <run> --gate frame',
    },
  },
  {
    match: /\bframe_run\b/i,
    hint: {
      file: 'decisions/DECISIONS.md',
      section_or_key: 'frame_run',
      allowed_values: DECISION_OPTIONS.frame_run,
      command: './bin/bsim decide <run> --type frame_run --option confirm',
    },
  },
  {
    match: /\b(?:Success measures|Fixed constraints|Decision preferences|SM-|FC-|DP-)\b/i,
    hint: {
      file: 'frame/GOAL.md',
      section_or_key: FRAME_TABLES.map(t => `## ${t.heading}`).join(', '),
      command: './bin/bsim check <run> --gate frame',
    },
  },
]

const PANEL_HINT_RULES: readonly HintRule[] = [
  {
    match: /\b(?:verdict|confidence|lens|top_|must_answer|kill_criteria|basis_refs)\b/i,
    hint: {
      file: 'panel/verdicts/<lens>.json',
      section_or_key: VERDICT_KEYS.join(', '),
      allowed_values: PANEL_VERDICTS,
      command: './bin/bsim check <run> --gate panel',
    },
  },
  {
    match: /\b(?:PANEL\.md|consensus|dissent|conditions|unanswered|strong_oppose)\b/i,
    hint: {
      file: 'panel/PANEL.md',
      section_or_key: PANEL_REPORTS.join(', '),
      command: './bin/bsim check <run> --gate panel',
    },
  },
  {
    match: /\bbrief\.md\b/i,
    hint: {
      file: 'panel/brief.md',
      section_or_key: '- Run / - Question / - Basis / - Scenarios',
      command: './bin/bsim check <run> --gate panel',
    },
  },
]

const BRIEF_HINT_RULES: readonly HintRule[] = [
  {
    match: /\b(?:recommendation|confidence|crux|effect_kind|route_kind|severity)\b/i,
    hint: {
      file: 'assessment/DECISION.json',
      section_or_key: 'call / crux / change / gaps',
      allowed_values: [...RECOMMENDATIONS, ...CONFIDENCES, ...CRUX_STATUSES, ...EFFECT_KINDS, ...ROUTE_KINDS, ...SEVERITIES],
      command: './bin/bsim brief <run> --sync-facts',
    },
  },
  {
    match: /\b(?:digest|region|ASSESSMENT\.md|dissent|condition|basis|scenario|metric)\b/i,
    hint: {
      file: 'assessment/DECISION.json',
      section_or_key: 'DECISION.json -> ASSESSMENT.md brief region',
      command: './bin/bsim brief <run> --write',
    },
  },
]

const GATE_DEFAULTS: Readonly<Record<string, GateRepairHint>> = {
  basis: {
    file: 'basis/basis.json',
    section_or_key: `## ${BASIS_SECTIONS[1]} (${REQUIRED_COLUMNS.join('|')})`,
    allowed_values: STATUSES,
    command: './bin/bsim basis <run> --write',
  },
  sources: {
    file: 'basis/sources.json',
    section_or_key: `sources[].{${SOURCE_COLUMNS.join(',')}}`,
    allowed_values: SOURCE_KINDS,
    command: './bin/bsim check <run> --gate sources',
  },
  frame: {
    file: 'frame/GOAL.md',
    section_or_key: FRAME_SECTIONS.map(s => `## ${s}`).join(', '),
    command: './bin/bsim check <run> --gate frame',
  },
  panel: {
    file: 'panel/verdicts/<lens>.json',
    section_or_key: VERDICT_KEYS.join(', '),
    allowed_values: PANEL_VERDICTS,
    command: './bin/bsim check <run> --gate panel',
  },
  brief: {
    file: 'assessment/DECISION.json',
    section_or_key: 'call / crux / change / against / gaps / instrument',
    allowed_values: RECOMMENDATIONS,
    command: './bin/bsim brief <run> --sync-facts',
  },
  scenario: {
    file: 'scenarios/<method-artifact>.json',
    section_or_key: 'run `bsim methods --describe <id>` for required schema and formulas',
    command: './bin/bsim calc <run>',
  },
  final: {
    file: 'deliverables/FINAL.md',
    section_or_key: V9_FINAL_SECTIONS.map(s => `## ${s}`).join(', '),
    command: './bin/bsim check <run> --gate final',
  },
  plan: {
    file: 'candidates/C*/PLAN.md',
    section_or_key: Object.keys(PLAN_TABLES).map(s => `## ${s}`).join(', '),
    command: './bin/bsim check <run> --gate plan',
  },
  authorize: {
    file: 'decisions/DECISIONS.md',
    section_or_key: 'basis_authorize',
    allowed_values: DECISION_OPTIONS.basis_authorize,
    command: './bin/bsim digest <run>',
  },
  review: {
    file: 'decisions/DECISIONS.md',
    section_or_key: 'review_route',
    allowed_values: DECISION_OPTIONS.review_route,
    command: './bin/bsim check <run> --gate review',
  },
  pev: {
    file: 'pev/a/iter-<n>/VALIDATE.md',
    section_or_key: '## Hook results / ## Findings / validation_verdict',
    command: './bin/bsim check <run> --gate pev',
  },
  assessment: {
    file: 'assessment/ASSESSMENT.md',
    section_or_key: 'assessment/DECISIONS.md (D-IDs)',
    command: './bin/bsim check <run> --gate assessment',
  },
  structure: {
    file: 'CURRENT.md',
    section_or_key: 'required case files and state consistency',
    command: './bin/bsim status <run>',
  },
  trace: {
    file: 'TRACE.md',
    section_or_key: 'session_id / child sessions / logs/asks.jsonl',
    command: './bin/bsim trace <run>',
  },
  record: {
    file: 'RUN_RECORD.md',
    section_or_key: '## Identity (write-once)',
    command: './bin/bsim check <run> --gate record',
  },
  pack: {
    file: 'state.json',
    section_or_key: 'agent_pack',
    command: './bin/bsim accept-pack <run>',
  },
}

const GATE_RULES: Readonly<Record<string, readonly HintRule[]>> = {
  basis: BASIS_HINT_RULES,
  sources: SOURCES_HINT_RULES,
  frame: FRAME_HINT_RULES,
  panel: PANEL_HINT_RULES,
  brief: BRIEF_HINT_RULES,
}

function pushUnique(out: GateRepairHint[], seen: Set<string>, hint: GateRepairHint): void {
  if (out.length >= MAX_GATE_HINTS) return
  const key = `${hint.file}::${hint.section_or_key}`
  if (seen.has(key)) return
  seen.add(key)
  out.push(hint)
}

function collectForGate(
  gateName: string,
  errors: readonly string[],
  out: GateRepairHint[],
  seen: Set<string>,
  methodId?: string,
): void {
  if (gateName === 'scenario' && methodId && hasNodeSimulationMethod(methodId)) {
    for (const hint of getNodeSimulationMethod(methodId).gateHints(errors)) {
      pushUnique(out, seen, hint)
      if (out.length >= MAX_GATE_HINTS) return
    }
    return
  }
  const rules = GATE_RULES[gateName] ?? []
  for (const err of errors) {
    for (const rule of rules) {
      if (rule.match.test(err)) pushUnique(out, seen, rule.hint)
      if (out.length >= MAX_GATE_HINTS) return
    }
  }
  const fallback = GATE_DEFAULTS[gateName]
  if (fallback) pushUnique(out, seen, fallback)
}

/** Optional method context forwarded into {@link deriveGateHints}. */
export interface DeriveGateHintsOptions {
  readonly methodId?: string | undefined
}

/**
 * Derive up to `MAX_GATE_HINTS` (5) deduplicated repair coordinates from a
 * failed gate result using only exported owner constants.
 */
export function deriveGateHints(
  gate: string,
  errors: readonly string[],
  parts: readonly NamedGateResult[] = [],
  options: DeriveGateHintsOptions = {},
): GateRepairHint[] {
  const out: GateRepairHint[] = []
  const seen = new Set<string>()
  const methodId = options.methodId
  const failingParts = parts.filter(part => !part.ok)
  if (failingParts.length > 0) {
    for (const part of failingParts) {
      collectForGate(part.name, part.errors, out, seen, methodId)
      if (out.length >= MAX_GATE_HINTS) return out
    }
    return out
  }
  if (errors.length === 0) return out
  const gateNames = gate.split(/[/,+]/).map(s => s.trim()).filter(Boolean)
  for (const name of gateNames) {
    collectForGate(name, errors, out, seen, methodId)
    if (out.length >= MAX_GATE_HINTS) return out
  }
  if (out.length === 0) {
    pushUnique(out, seen, {
      file: 'CURRENT.md',
      section_or_key: gate,
      command: `./bin/bsim check <run> --gate ${gate}`,
    })
  }
  return out
}
