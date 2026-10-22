# Proposal: 2026-10-22-final-evidence-map

## Why

`decision-brief` says every material claim cites a `B-*`, a `D-*`, or a named
evidence file, and its scenario promises the final gate fails when a source is
missing. The gate never reads citations: it matches section headings, `TBD/TODO`,
and the H2 row, so a FINAL with an empty `## Evidence map` passes.

The requirement promised more than any keyless check can judge. This change makes
the mechanical half real and names the human half.

## What Changes

- `decision-brief`: a FINAL SHALL carry a non-empty `## Evidence map`; the final
  gate SHALL fail when that section has no reference. Line-level citation quality
  is stated as a human review point.
- `final.mjs`: read the body under `## Evidence map` and reject an empty one.
- 明确不做：no inline-citation parser, no change to the section list, no new gate.

## Capabilities

### New Capabilities

### Modified Capabilities

- `decision-brief`: "FINAL cites evidence and a human decision" gains the
  evidence-map rule and a scenario for the mechanical check.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/gates/final.mjs`,
  `openspec/specs/decision-brief/spec.md`.
- Compatibility: a FINAL with a populated evidence map is unaffected; the
  historical `sample-1` FINAL has one.
- Acceptance: a blank evidence map is red, a cited one is green.

## Decomposition

- source_issue: `2026-10-22-final-empty-evidence-map`
- change_count: 1
- why_this_many: one capability, one gate rule, one landing.
- not_split_because: the spec text and the gate must land together, or the
  contract keeps promising a check that does not exist.
- landing_order: 1/1

## Change Focus

- primary owner: `src/lib/gates/final.mjs`
- seam: gate
- bounded question: does the final gate check the evidence it claims to?
- adjacent contracts: `decision-brief` spec, `docs/design/30`
- evidence seam: `tests/lib/artifact-gates.test.mjs`
- not in scope: judging whether a cited source supports the claim
- triggered policies: evidence-and-claims, simple-reliable-control

## Approval

- approver: operator
- date: 2026-10-22
- decision: approved
- conditions: the failure names the evidence map; the human-review boundary is
  written into the requirement.

## Routing

- level: L2
- owner files: `src/lib/gates/final.mjs`, `openspec/specs/decision-brief/spec.md`
- single home: the capability spec
- discovery entry: `docs/00-index.md` → `openspec/specs/decision-brief`
- earliest capture layer: the red test in `tests/lib/artifact-gates.test.mjs`
