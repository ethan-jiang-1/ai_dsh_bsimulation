# Proposal: 2026-10-30-spec-basis-lifecycle

## Why

Four `simulation-basis` clauses still describe an older Basis lifecycle. The ledger is created at the `basis` phase, not by `init`; `init` creates empty phase directories and does not write `sources.json` or seed `SRC-1` (D37). The source-resolution requirement still says readiness waits for "I5", and the sensitivity requirement still owns the restricted web guard that `run-protocol` enforces.

## What Changes

- MODIFIED `Every run owns one Basis ledger`: the Basis exists from the `basis` phase, not at init.
- MODIFIED `Every Basis source has an id and a ledger`: the ledger's first write seeds `SRC-1`; `init` does not write `sources.json`.
- MODIFIED `Source readiness and sensitivity are declared`: keep the sensitivity values and the `secret` refusal; delegate the restricted web guard to `run-protocol`.
- MODIFIED `Basis rows resolve source ids`: drop the "until I5" clause; the assessment contract owns readiness.
- 明确不做：不改 init、ledger、sources gate 或 host guard 代码，不新增 requirement，不动其他 capability。

## Capabilities

### New Capabilities

- none: the Basis behavior already has an owner.

### Modified Capabilities

- `simulation-basis`: four requirements align with D37 and the assessment owner.

## Impact

- Owner files: `openspec/specs/simulation-basis/spec.md`; the four trace rows keep their titles.
- Compatibility: text-only alignment with `init.mjs`, the ledger writer, and `run-protocol`; no runtime change.
- Acceptance: issue items 9, 10, 11, and 20 are closed; `pnpm openspec:check`, `pnpm verify`, and `pnpm test` pass.

## Decomposition

- source_issue: `2026-10-30-openspec-authority-reconciliation`
- change_count: 8
- this_change: 6/8
- carried_issues: none
- why_this_many: the four Basis lifecycle clauses share one capability and one gate set; four blocks fit the ceiling.
- not_split_because: presence, first-write seeding, sensitivity, and reference resolution describe one ledger lifecycle; splitting them would leave the same gate with mixed eras.
- landing_order: after the cockpit change; before legacy and brief.

## Change Focus

- primary owner: `openspec/specs/simulation-basis/spec.md`
- seam: protocol
- bounded question: when does a Basis exist, who seeds the first source, and who owns restricted/secret web denial?
- adjacent contracts: `run-protocol` `A restricted run fences the shell`; `docs/decisions.md` D37; `packages/bizsim-pack/src/lib/ledger.mjs` and `init.mjs`.
- evidence seam: `tests/lib/basis/sources.test.mjs`, `tests/lib/basis/basis.test.mjs`, and the restricted guard test.
- not in scope: code changes, gate changes, and new source kinds.
- triggered policies: `openspec/policies/simple-reliable-control.md` (one owner per behavior).

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/simulation-basis/spec.md`
- discovery entry: the simulation-basis capability in `pnpm openspec:list --specs`
- earliest capture layer: the reconciliation issue's conflict list
