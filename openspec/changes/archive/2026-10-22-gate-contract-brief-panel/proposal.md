# Proposal: 2026-10-22-gate-contract-brief-panel

## Why

Two content gates still accept hollow deliverables:

- `checkFinal` requires the `## Human decision record` heading but never checks
  its body, and `## Open gaps` may be empty. A FINAL can claim a human decision
  without naming a decision row.
- `checkPanel` requires a filled `panel/brief.md` but does not require it to name
  the Basis or scenario inputs it claims to freeze. A prose brief with labels but
  no `B-*`/scenario reference passes.

The spec says FINAL records the human decision and discloses every gap, and the
panel brief freezes Basis/scenario inputs. The gates should enforce the
mechanical half.

## What Changes

- The final gate SHALL require at least one `DEC-*` reference in the `## Human
  decision record` body and require that id to exist in
  `decisions/DECISIONS.md`; it SHALL require a non-empty `## Open gaps` body.
- The panel gate SHALL require the brief to name at least one `B-*` Basis input
  and one scenario input (`S-*` or base/upside/downside).
- 明确不做：line-level citation quality, panel independence, dissent quality,
  or a model run; those remain human review.

## Capabilities

### New Capabilities

- none.

### Modified Capabilities

- `decision-brief`: the FINAL human row and open-gaps content.
- `expert-panel`: the brief names the frozen Basis/scenario inputs.

## Impact

- Owner files: `src/lib/gates/final.mjs`, `src/lib/gates/panel.mjs`,
  `openspec/specs/{decision-brief,expert-panel}/spec.md`,
  `docs/spec-trace.md`, `tests/lib/artifact-gates.test.mjs`,
  `tests/helpers/run.mjs`, the `deliver`/`simulate` skills or panel template
  note if needed.
- Compatibility: historical FINALs without a DEC reference will fail `--gate
  final`; that is the intended exposure. Live `acme` brief names B-* and
  base/upside/downside, so the new panel check passes.
- Acceptance: the new negative tests are red before the fix and green after;
  `pnpm verify`, `pnpm test`, `pnpm openspec:check` green.

## Decomposition

- source_issue: `2026-10-22-gate-contract-residual`
- change_count: 3
- why_this_many: this is the brief/panel content seam; Basis/scenario and
  protocol landed separately
- not_split_because: both gates check the provenance of the human-facing
  artifact and share the same fixture/brief; splitting them would leave one
  unverified content seam
- landing_order: 3/3 this change; 1/3 and 2/3 are archived

## Change Focus

- primary owner: the FINAL and panel gates
- seam: gate
- bounded question: what content must a FINAL human row and a panel brief name
  before the gate can call them present?
- adjacent contracts: decision ledger, evidence map, panel verdicts
- evidence seam: `tests/lib/artifact-gates.test.mjs`
- not in scope: citation quality, independence, dissent quality, model runs
- triggered policies: `openspec/policies/human-decision-boundaries.md`,
  `openspec/policies/evidence-and-claims.md`

## Approval

- approver: user instruction (2026-10-22 cleaning sweep)
- date: 2026-10-22
- decision: approved
- conditions: FINAL/panel content only; no model run

## Routing

- level: L2
- owner files: `src/lib/gates/final.mjs`, `src/lib/gates/panel.mjs`
- single home: each gate owns its artifact shape; the spec owns the contract
- discovery entry: `bsim check --gate final|panel`
- earliest capture layer: gate unit tests with seeded decisions and briefs
