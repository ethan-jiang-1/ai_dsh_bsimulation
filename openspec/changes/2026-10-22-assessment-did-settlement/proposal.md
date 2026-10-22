# Proposal: 2026-10-22-assessment-did-settlement

## Why

The assessment gate only checks that a D-* row has some claim text. A draft,
rejected, or unsupported D-ID can appear as a settled judgment, and FINAL’s
evidence map is a free line rather than a source map. A `reject` disposition can
unlock a FINAL that looks adopted. The FINAL template still says “closed only”
while the spec allows `reviewed`.

## What Changes

- Create an `assessment` capability for the D-ID register: id, claim,
  basis/evidence refs, confidence, impact, status (`draft|accepted|revised|rejected`),
  reviewer, plan effect. Accepted/revised require `evidence_ready` source ids and
  a `DEC-*` or `human:<name>` reviewer.
- The assessment gate rejects a settled `## Core conclusion` that cites a
  draft/rejected/unknown D-ID, and a settled D-ID without ready evidence.
- FINAL carries `- outcome_kind:` derived from the latest `candidate_disposition`
  (`adopt|revise|alternative|reject`), a source-map table
  (`claim | basis | judgment | decision | evidence`), and key judgments that cite
  only accepted/revised D-IDs.
- FINAL’s human record cites a real `DEC-*`; the outcome cannot contradict the
  disposition (a reject cannot produce an adopted FINAL).
- Resolve the FINAL-at-reviewed template/spec contradiction.
- Bump the run contract to v5; legacy runs keep the old assessment/final rules.
- 明确不做：no 15-field metadata block, no second terminal artifact, no prose
  quality gate.

## Capabilities

### New Capabilities

- `assessment`: the D-ID register, settlement status, and its gate.

### Modified Capabilities

- `decision-brief`: FINAL outcome, source map, and settled-judgment citations.

## Impact

- Owner files: new `gates/assessment-did.mjs` or the extended `gates/assessment.mjs`,
  `gates/final.mjs`, `state.mjs` (v5), the assessment/candidate/FINAL templates,
  the synthesize/deliver skills, run manual/NODES, docs, tests.
- Compatibility: new runs are v5; v0–v4 runs keep the old checks; no migration.
- Acceptance: draft/rejected/unsupported D-ID, a reject outcome, an unknown
  citation, and a missing source map fail; a valid accepted/revised set passes.

## Decomposition

- source_issue: `2026-10-22-did-acceptance-and-final-provenance`
- change_count: 1
- why_this_many: the D-ID schema and the FINAL outcome/source map are one
  evidence-to-brief seam; the FINAL rule is unverifiable without the status.
- not_split_because: a D-ID schema with no downstream consumer is empty; a FINAL
  rule with no settled register cannot be checked.
- landing_order: 1/1

## Change Focus

- primary owner: `assessment` + `decision-brief`
- seam: gate
- bounded question: can a draft or rejected judgment reach a brief that looks
  adopted?
- adjacent contracts: `simulation-basis` (source readiness), `run-protocol`
  (H2/iteration), `candidate-plan` (I7).
- evidence seam: `tests/lib/did-settlement.test.mjs`.
- not in scope: candidate content, a second terminal artifact, prose quality.
- triggered policies: none: no policy file applies; this is the assessment/brief
  settlement contract.

## Approval

- approver: user (direct instruction)
- date: 2026-10-23
- decision: approved
- conditions: follow the issue scope and `_backlog/methods/issues-to-openspec.md`;
  no vendor edits; keep the single state writer.

## Routing

- level: L2
- owner files: `packages/bizsim-pack/src/lib/gates/`,
  `packages/bizsim-pack/src/lib/state.mjs`, the run templates, the
  synthesize/deliver skills, `docs/`.
- single home: `openspec/specs/assessment/spec.md` + `openspec/specs/decision-brief/spec.md`
- discovery entry: `_backlog/issues/2026-10-22-did-acceptance-and-final-provenance.md`
- earliest capture layer: a keyless test in `tests/lib/did-settlement.test.mjs`
