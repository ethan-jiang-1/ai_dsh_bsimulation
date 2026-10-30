# Proposal: 2026-10-23-decision-brief-minimum

> **Archive status: partially superseded (2026-10-30).** History, not current
> authority. “New runs are v9” is an era fact; the current schema is v10. The
> v9 brief/render/readiness contract survives. See [STATUS.md](../STATUS.md).

## Why

A case can close with a brief that has headings but no judgment. On 2026-10-23,
probes on a `/tmp` copy of `runs/sample-3` passed `assessment`, `panel`,
`scenario`, and `final` with placeholder cells and `Cited B-001.` bodies. The
projection then mirrors the hollow artifact: a cockpit built first would make
the hollow brief prettier, not decidable.

C0
([brief prototype and transcripts](../../../../_backlog/_archive/research/2026-10-23-cockpit-c0-brief-prototype/2026-10-23-cockpit-c0-brief-prototype.md))
hand-wrote the five-block brief from `runs/sample-1` and cold-read it with two
independent readers: both scored 6/6 and chose the recorded call. The failures
were precision — units, scales, derived counts, provenance, codes — and every
one is a field. This change turns those findings into one machine source, one
gate, and one producer.

The v8 on-demand boundary is landed, so **v9** is the decision-brief boundary.
No v7/v8 run is migrated.

## What Changes

- Add `assessment/DECISION.json` (schema `decision-brief/1`) as the only
  authored brief. `bsim brief <run> --write` renders a marked
  `## Decision brief` region into ASSESSMENT and, when present, a v9 FINAL. The
  renderer is deterministic, refuses an invalid brief or a missing marker, and
  its digest covers the JSON plus the latest `candidate_disposition` row.
- Add a `brief` gate (`bsim check <run> --gate brief`, minimum schema 9) with
  the per-run-type depth matrix, derived readiness (`not_ready |
  ready_with_gaps | ready | legacy`), and placeholder rules.
- Integrate the v9 contract: `structure` requires the brief at the same phase
  set as ASSESSMENT (`simulated`+); the v9 `final` gate requires
  `## Decision brief` in place of `## One-minute summary`; new runs are
  `run_schema_version: 9`.
- Update the producer: `synthesize` writes the brief before
  `bsim advance --to reviewed` and before H1; `deliver` writes FINAL from the v9
  template then re-renders; the persona and `reference/OPERATIONS.md` carry the
  H1/H2 card shape; the ledger template header says `note`.
- Add a committed negative corpus (the four §1 probes plus a circular evidence
  route) and a v9 positive fixture built from `runs/sample-1` content, with
  renderer, gate, CLI, and structure/final tests.

明确不做：no Markdown-table parser; no second brief source or terminal
deliverable; no prose-quality grading; no trust score; no second writer or HITL
path; no cockpit/client work (C2); no v7/v8 migration.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `decision-brief`: one authored brief, rendered region, required depth,
  readiness, brief/final gate, placeholder rules.
- `run-protocol`: v9 run schema, the phase-aware structure set, and the v9 final
  section boundary.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/brief.mjs` (new shared module),
  `src/lib/state.mjs`, `src/lib/gates/structure.mjs`, `src/lib/gates/final.mjs`,
  `src/lib/check.mjs`, `scripts/bsim/commands/brief.mjs`,
  `scripts/bsim/cli.mjs`, `workspace/templates/run/deliverables/FINAL.template.md`,
  `workspace/templates/run/decisions/DECISIONS.md`,
  `presets/lead/skills/synthesize/SKILL.md`,
  `presets/lead/skills/deliver/SKILL.md`, `presets/lead/agent.cordis.yml`,
  `workspace/templates/run/reference/OPERATIONS.md`,
  `docs/design/50-run-state.md`, `docs/spec-trace.md`, `docs/decisions.md`,
  `tests/fixtures/`, `tests/lib/`, `tests/cli/`, `tests/contracts/`.
- Compatibility: v7 keeps the 19-file gate; v8 keeps its on-demand structure
  and 12-section FINAL and is `legacy` for the brief. The schema bump affects
  new runs only; no existing run is rewritten.
- Acceptance: the issue's `## 验收标准`; `pnpm verify`, `pnpm test`, and
  `pnpm openspec:check` green; the cold read scores ≥5/6 and names one `change`
  item.

## Decomposition

- source_issue: `2026-10-23-decision-brief-contract`
- change_count: 1
- why_this_many: the schema, renderer, gate, v9 structure, and producer are one
  contract; a gate without a producer is checkbox theater, and a renderer
  without a gate is a second unvalidated view.
- not_split_because: splitting the skills/templates from the gate would let a
  gate land without a producer; the UI is a view and stays in C2.
- landing_order: 1 (before `2026-10-23-cockpit-decision-surface`)

## Change Focus

- primary owner: `decision-brief`
- seam: protocol
- bounded question: can one authored JSON brief produce a credible, gated
  region in ASSESSMENT/FINAL for v9 without a second source?
- adjacent contracts: `run-protocol` (schema/structure/final), `assessment`
  (D-ID rules reused, no delta), `expert-panel` (panel verdicts reused, no
  delta)
- evidence seam: the C0 prototype and cold read; the four hollow probes;
  `runs/sample-1` as the legacy fixture and the content source for the v9
  positive fixture
- not in scope: cockpit projection/client (C2), cross-run profile (T-010),
  execution/retro (T-008), Monte Carlo (T-003)
- triggered policies: none: no policy triggered; no vendor edit, no second
  state writer, and the host boundary is unchanged

## Approval

- approver: human: repository owner (session instruction, 2026-10-23)
- date: 2026-10-23
- decision: approved
- conditions: v9 only; v7/v8 unchanged and unbumped; no gate weakening; no
  migration; one brief source; no second writer/HITL path; no client/UI work;
  stop and return to the issue if the schema would need a second source.

## Routing

- level: L2
- owner files: as `## Impact`
- single home: `openspec/specs/decision-brief/spec.md` for the brief contract;
  `packages/bizsim-pack/src/lib/brief.mjs` for parse/validate/readiness/render
- discovery entry: `_backlog/issues/2026-10-23-decision-brief-contract.md` →
  this change → the `decision-brief` spec
- earliest capture layer: the v9 FINAL template, the `synthesize` skill, and the
  `brief` gate
