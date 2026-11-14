# Proposal: gate-grammar-corpus

## Why

This is the third and last landing of the governance ratchet. `2/3`
`artifact-channel-strict` sealed the product grammar channel, but the asset
baseline still let a gate regress silently: the old corpus had six invalid
documents, none of them called the real `runGate`, and the pointwise
`artifact-gates` test plus the mutant suites measured helper fixtures rather than
the real-entry corpus. The 2026-11-14 audit (`_backlog/research/governance-ratchet`)
records the gap; the trigger is to make the corpus and the kill-rate baseline
prove the contract through the public entry before this card can close.

## 可观察断言

- 入口: `pnpm test:spec` (the `grammar-corpus` suite) and `pnpm test:mutants`.
- 看到: the corpus covers five gates plus runtime entries, every invalid document is rejected by the real `runGate`/`publishRun`/`writeBrief`/`assertCaseTarget` with the declared `G*`/`BUG-*`, and all fourteen canonical mutants are killed by a gate or CLI suite.
- 反例: change a fixture's expected rule or delete a guard; the corpus suite must fail, and `pnpm test:mutants` must report `SURVIVED` for the matching mutant.

## What Changes

- Expand `tests/fixtures/grammar/` to five gates (`frame`, `basis`, `assessment`, `panel`, `final`) with at least six invalid documents each, seven valid baselines, and nine runtime entries for `G17`/`G18`/`G20`; each document carries one `<!-- corpus: ... -->` directive and the `BUG-068`..`074` tags where they apply.
- Move `grammar-corpus.spec.mjs` to `tests/lib/gates/` and drive the real entries: `runGate` for every document, `publishRun` for receipts/logs, `writeBrief` for the half-write rollback, and `assertCaseTarget` for the run-set root.
- Replace the absorbed pointwise assertions in `artifact-gates.spec.mjs` with the corpus; keep the `pev` header-key cases and the `frame/RUN.md` fenced-question case that the corpus does not reach.
- Extend `checks/mutants/run.mjs` from ten to fourteen canonical defects (add panel fence-blind report, cross-workspace receipt, unchecked symlink segment, skipped transaction rollback); every suite is a gate/CLI suite, never `tests/lib/core/*`.
- Run `pnpm test:mutants` at pre-push and in `release:smoke`, not on every commit; update `docs/testing.md`, `docs/design/85-artifact-grammar.md`, `docs/spec-trace.md`, `dev/README.md`, `tests/README.md`, and `checks/README.md`.
- 明确不做：no product runtime or capability-spec change; no new `G*` rule; no second corpus or a parallel gate.

## Capabilities

### New Capabilities

- none: this is a test/tooling change with `skip_specs: true`; no product behavior changes.

### Modified Capabilities

- none: the owner is the test corpus, the mutant baseline, and the hook wiring.

## Impact

- Owner files: `tests/lib/gates/grammar-corpus.spec.mjs`, `tests/fixtures/grammar/`, `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/README.md`, `checks/mutants/run.mjs`, `dev/hooks/pre-push`, `package.json`, `docs/spec-trace.md`, `docs/testing.md`, `docs/design/85-artifact-grammar.md`, `docs/guides/64-repo-hygiene.md`, `dev/README.md`, `tests/README.md`, `checks/README.md`.
- Compatibility: tests and dev tooling only; no state, FINAL provenance, digest, or vendor change; the old corpus path is removed.
- Acceptance: `pnpm test:spec`, `pnpm test:checks`, `pnpm test:mutants` (14/14), `pnpm verify:fast`, and `pnpm openspec:check` are green; an independent reviewer verifies AC6/AC7 and the aggregate card ACs.

## Decomposition

- source_issue: `2026-11-14-governance-and-grammar-ratchet`
- change_count: 3
- this_change: 3/3
- carried_issues: none
- why_this_many: the corpus, the mutant baseline, and the hook wiring are one asset seam; `1/3` built the cage and `2/3` sealed the channel, so this landing has to prove the cage catches a real gate defect.
- not_split_because: the corpus and the mutants share the same fixtures and the same gate/CLI suites; splitting them would create a half-measured baseline.
- landing_order: `closeout-proof-ratchet` → `artifact-channel-strict` → `gate-grammar-corpus`

## Change Focus

- primary owner: `tests/lib/gates/grammar-corpus.spec.mjs` plus `tests/fixtures/grammar/`
- seam: gate
- bounded question: does every grammar rule fail through the real gate, and does every canonical defect die in a gate or CLI suite?
- adjacent contracts: `docs/spec-trace.md` proofs, the mutant baseline, the pre-push/release chain, and the lane map.
- evidence seam: the corpus suite, `pnpm test:mutants` reports, and `pnpm test:spec`.
- not in scope: product runtime, capability specs, new grammar rules, and a second corpus.
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface; this changes tests, the mutant baseline, and dev hooks, not product state or the grammar contract.

## Routing

- class: contract
- single home: `tests/lib/gates/grammar-corpus.spec.mjs` and `tests/fixtures/grammar/` for the corpus; `checks/mutants/run.mjs` for the kill-rate baseline
- discovery entry: `pnpm test:spec` fails at the corpus suite; `pnpm test:mutants` prints the surviving mutant
- earliest capture layer: research `governance-ratchet` → change design; the fixtures and mutants land here
