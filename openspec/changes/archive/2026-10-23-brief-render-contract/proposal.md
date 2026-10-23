# Proposal: brief-render-contract

## Why

The T-016 run `runs/case-acme-lead` was published with a valid
`assessment/DECISION.json` whose rendered FINAL brief shows
`- dissent finance: undefined` and `- red team: undefined — kill: undefined`.
The validator only checks that `against.dissent` / `against.red_team` are
non-empty arrays; the renderer reads different subfield names; the spec names
neither. A brief can pass `bsim brief` and `--gate brief` and still publish a
column of `undefined`. The defect is filed at
`_backlog/issues/2026-10-23-brief-render-field-contract.md`; the published run
is not retro-edited.

## What Changes

- Name the canonical row fields in the `decision-brief` contract:
  `against.dissent[].claim` + `what_would_resolve` (or `resolved_by`),
  `against.red_team[].failure_mode` + `kill_criterion`,
  `change[].current` + `source` (or `reason`).
- Make the renderer render those fields and accept the legacy shapes
  (`dissent`, `criterion`, missing `current`) with explicit "(not stated)"
  text, never `undefined`.
- Make `bsim brief --write` refuse a rendered region containing `undefined` or
  `[object Object]`, writing no file.
- Add regression tests for a legacy-shaped brief and the write guard; update
  the producer reference and the trace row.
- 明确不做：no run-schema bump, no retro-edit of published runs, no strict
  validator rule that would retroactively fail an existing v9 brief, no prose
  grading, no second brief source.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `decision-brief`: name the row fields, render legacy shapes, and refuse an
  undefined render.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/brief.mjs`,
  `workspace/templates/run/reference/OPERATIONS.md`,
  `presets/lead/skills/synthesize/SKILL.md`,
  `openspec/specs/decision-brief/spec.md`, `docs/spec-trace.md`,
  `tests/lib/brief.test.mjs`.
- Compatibility: validation is unchanged, so an existing v9 brief keeps
  passing; only the rendered output and the write guard change. The published
  `case-acme-lead` FINAL remains byte-identical (not re-rendered).
- Acceptance: a legacy-shaped brief renders no `undefined`; a brief whose
  render would still contain `undefined` is refused by `--write`; `pnpm verify`,
  `pnpm test`, and `pnpm openspec:check` are green.

## Decomposition

- source_issue: `2026-10-23-brief-render-field-contract`
- change_count: 1
- why_this_many: the row-field contract, the renderer, and the write guard are
  one seam; a spec without the guard still ships `undefined`.
- not_split_because: splitting the renderer from the contract would leave the
  producer free to author unrenderable rows.
- landing_order: 1 (independent; no dependency on the digest change)

## Change Focus

- primary owner: `decision-brief`
- seam: protocol
- bounded question: can every accepted brief row render as authored text
  without a bare `undefined` in a published region?
- adjacent contracts: `run-protocol` (no change), `assessment` (no change),
  `expert-panel` (no change)
- evidence seam: the published `runs/case-acme-lead` FINAL snapshot and
  `assessment/DECISION.json`; the bug card's repro
- not in scope: re-rendering the published run, schema or validator
  tightening, cockpit rendering, prose grading
- triggered policies: none: no vendor edit, no state writer change, no gate
  weakening, no host boundary change

## Approval

- approver: human: repository owner (session instruction, 2026-10-23)
- date: 2026-10-23
- decision: approved
- conditions: forward-looking only; do not retro-edit the published FINAL;
  keep the validator compatible with existing v9 briefs; no schema bump; land
  with a regression test and archive.

## Routing

- level: L2
- owner files: as `## Impact`
- single home: `openspec/specs/decision-brief/spec.md` for the row-field
  contract; `packages/bizsim-pack/src/lib/brief.mjs` for validate/render/write
- discovery entry: `_backlog/issues/2026-10-23-brief-render-field-contract.md`
  → this change → the `decision-brief` spec
- earliest capture layer: the `synthesize` skill and the
  `reference/OPERATIONS.md` brief block
