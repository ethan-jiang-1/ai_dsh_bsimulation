# Proposal: scenario-calc-wording

## Why

`scenario-model` requires numeric outputs to come from `src/lib/calc` or an
explicit formula, but no `src/lib/calc` module exists. The “or” keeps the
requirement satisfiable, but the named path sends a fresh agent looking for a
module that was never built. `docs/design/30` already marks it as planned.

## What Changes

- Modify the “Derived metrics are computed, not narrated” requirement to say “a
  deterministic calculator (when one exists) or an explicit formula”.
- Keep the `derived_metric` row shape (`formula_ref`, `input_basis_refs`) and
  the “no invented number in prose” rule.
- Add a contract test that the scenario spec does not name `src/lib/calc`.
- 明确不做：no calculator implementation, no gate change, no new capability.

## Capabilities

### New Capabilities

- none.

### Modified Capabilities

- `scenario-model`: the calculator reference no longer names a nonexistent path.

## Impact

- Owner files: `openspec/specs/scenario-model/spec.md`,
  `tests/contracts/authority.test.mjs`.
- Compatibility: no behavior change; the scenario gate already checks formula
  and `B-*` presence.
- Acceptance: the new contract test is red before the archive and green after;
  `openspec validate --strict`, `pnpm verify`, `pnpm test`.

## Decomposition

- source_issue: `_backlog/issues/2026-10-22-scenario-calc-wording.md`
- change_count: 1
- why_this_many: one capability, one requirement, one landing.
- not_split_because: no second capability; no code.
- landing_order: 1/1

## Change Focus

- primary owner: `scenario-model`
- seam: docs/contract
- bounded question: should the spec name a module that does not exist?
- adjacent contracts: `docs/design/30`, the scenario gate
- evidence seam: `tests/contracts/authority.test.mjs`
- not in scope: building the calculator
- triggered policies: evidence-and-claims

## Approval

- approver: user instruction (2026-10-22, "推进优化")
- date: 2026-10-22
- decision: approved
- conditions: text-only; no code or gate change

## Routing

- level: L2
- owner files: `openspec/specs/scenario-model/spec.md`,
  `tests/contracts/authority.test.mjs`
- single home: the scenario spec
- discovery entry: `openspec/specs/scenario-model/spec.md`
- earliest capture layer: keyless contract test
