# Proposal: brief-basis-digest-binding

## Why

After the Basis freezes, `state.basis_digest` is a 64-hex fingerprint and the brief's `provenance.source_basis_digest` must match it. The validator allowed `null` to skip the comparison, so writing `null` into the brief let a stale brief pass the `brief` gate and every phase advance that depends on it (BUG-739). A wrong hex value was correctly rejected; `null` was not.

## 可观察断言

- 入口: `bsim check <run> --gate brief` on a reviewed case whose Basis is frozen and whose `assessment/DECISION.json` carries `provenance.source_basis_digest`.
- 看到: a wrong digest and a `null` digest both fail naming the field, while the frozen digest passes; a case that has not frozen its Basis still accepts `null`.
- 反例: restoring the `!== null` guard makes the named regression accept `null` again.

## What Changes

- `validateProvenance` compares `provenance.source_basis_digest` against a string `state.basis_digest` unconditionally; `null` is "no claim" and therefore a mismatch when the basis is frozen.
- 明确不做: no change to the pre-freeze rule (`state.basis_digest === null` still accepts `null`), no change to how the digest is computed, no `vendor/dsh` edit.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/brief-core.ts`, `tests/helpers/bundle/final.ts` (the fixture helper keeps an authored brief in step with a frozen case)
- Compatibility: an unfrozen case keeps accepting `null`; a standalone `validateBrief` without state is unchanged; the digest value itself is untouched.
- Acceptance: `tests/lib/gates/gates.spec.ts` (the named regression), the contract/gate/cockpit/run suites, `pnpm backlog:prove-red BUG-739`.

## Decomposition

- source_issue: `BUG-739-null-source-basis-digest-bypasses-brief-freshness-gate`
- change_count: 1
- this_change: `brief-basis-digest-binding`
- carried_issues: none
- why_this_many: one rule (a frozen basis binds the brief's provenance) and one owner (`brief-core.ts`).
- not_split_because: `null` and a wrong hex are the same comparison; one predicate covers both.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/brief-core.ts`
- seam: gate
- bounded question: does a frozen basis treat an absent digest claim as a match, or as a mismatch?
- adjacent contracts: `run/protocol` basis freeze, `artifacts/decision-brief` provenance
- evidence seam: `bsim check --gate brief` over real artifacts (`tests/lib/gates/gates.spec.ts`)
- not in scope: digest computation, brief re-rendering UX, pre-freeze validation
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/brief-core.ts`
- discovery entry: `bsim check <run> --gate brief`
- earliest capture layer: gate evaluation (`tests/lib/gates/gates.spec.ts`)
