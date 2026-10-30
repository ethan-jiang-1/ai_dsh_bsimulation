# Proposal: 2026-10-30-spec-run-gates

## Why

Four `run-gates` clauses still describe an older contract. The brief requirement says new runs use v9 while `RUN_SCHEMA_VERSION` is 10; the trace gate requires a "BizSim Lead persona" that the code and `run-protocol` explicitly do not require; the pack gate passes only on an exact identity match although `pack_accept` is the landed continuation path; and the publish gate restates the whole present-evidence contract that `run-protocol` owns.

## What Changes

- REPLACE `A case at the current schema requires the decision brief` with `A current-schema case requires the decision brief`: v10/current, same phase set, same brief.
- MODIFIED `The trace gate requires a completed turn with provable provenance`: remove the persona and prompt-prose requirement; keep preset, cwd, tool face, assistant message, and `turn/end`.
- MODIFIED `The pack gate fails a mismatched agent pack`: pass on a matching identity or a matching `pack_accept`; fail closed outside the supported schema; keep the `unpinned` legacy report.
- MODIFIED `Publishing requires a present record`: delegate the log/receipt/reconciliation detail to `run-protocol`; keep the gate's pass/fail result.
- 明确不做：不改 gate 代码或 `PHASE_GATES`，不改 state，不新增 gate，不动其他 capability。

## Capabilities

### New Capabilities

- none: the gate behavior already has an owner.

### Modified Capabilities

- `run-gates`: four requirements align with v10, `pack_accept`, and the publish evidence owner.

## Impact

- Owner files: `openspec/specs/run-gates/spec.md`; `docs/spec-trace.md` renames the brief row once archived.
- Compatibility: text-only alignment with `RUN_SCHEMA_VERSION=10`, `checkAgentPack`, and `run-protocol`; no gate or state change.
- Acceptance: issue items 1, 4, 8, and 18 are closed; `pnpm openspec:check`, `pnpm verify`, and `pnpm test` pass.

## Decomposition

- source_issue: `2026-10-30-openspec-authority-reconciliation`
- change_count: 8
- this_change: 4/8
- carried_issues: none
- why_this_many: all four blocks are one capability and one gate-set owner; four added/modified blocks fit the ceiling.
- not_split_because: the four clauses describe what a current gate set enforces; splitting them would leave the gate set with mixed eras.
- landing_order: after the deployment and run-protocol changes; before cockpit, basis, legacy, and brief.

## Change Focus

- primary owner: `openspec/specs/run-gates/spec.md`
- seam: gate
- bounded question: which gate behavior is current when the schema is v10, `pack_accept` is explicit, and publish evidence lives in `run-protocol`?
- adjacent contracts: `run-protocol` `Publish accepts a portable present receipt`; `packages/bizsim-pack/src/lib/gates/agent-pack.mjs`; `RUN_SCHEMA_VERSION` in `state.mjs`.
- evidence seam: `tests/lib/gates/agent-pack.test.mjs`, `tests/lib/host/host-publish.test.mjs`, `tests/lib/state/trace.test.mjs`, and the brief gate tests.
- not in scope: changing gate code, adding gates, or rewriting publish evidence.
- triggered policies: `openspec/policies/simple-reliable-control.md` (one owner per behavior).

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/run-gates/spec.md`
- discovery entry: the run-gates capability in `pnpm openspec:list --specs`
- earliest capture layer: the reconciliation issue's conflict list
