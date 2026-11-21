# Proposal: process-summary-outcome

## Why

A closed, delivered case (`phase: closed`, `deliverables/FINAL.md` present) is
summarized as `待关闭与交付` because the closed stage's `state` is `current`; the
summary checks the stage state before it checks the FINAL artifact. The same
screen shows `已关闭`, a red blocked dot, and a pending summary
([BUG-187](../../../_backlog/bugs/BUG-187-closed-case-summary-pending.md)).

## 可观察断言

- 入口: the Process tab (`buildProcessDetail`) for a closed run with FINAL.
- 看到: `summary.key` is `closedDelivered` even when the closed stage is `current` or a later `check:*` failed; the exception remains visible.
- 反例: remove the `present('final')` check; the named process test returns `closedPending`.

## What Changes

- The closed summary derives from the durable artifact (`FINAL.md`), not the phase state.
- A later gate failure stays a separate `exception`; a closed run without FINAL stays pending.
- 明确不做：no new phase state, no client copy change, no gate semantics change.

## Capabilities

### New Capabilities

- none: `cockpit` owns the process document.

### Modified Capabilities

- `cockpit`: a closed run with FINAL is summarized as delivered, independent of a later gate exception.

## Impact

- Owner files: `packages/bizsim-pack/src/cockpit/process.mjs`, `tests/lib/cockpit/cockpit-process.spec.mjs`, `checks/test/suite-census.json`, `docs/spec-trace.md`.
- Compatibility: a closed run without FINAL still reads `closedPending`; an unresolved gate still renders as an exception.
- Acceptance: red process test before the fix, green after; `prove-red` RED then GREEN; J10 controlled observation.

## Decomposition

- source_issue: `BUG-187-closed-case-summary-pending`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one summary rule; one reader.
- not_split_because: the summary and its boundary are one branch.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `summaryOf` in `packages/bizsim-pack/src/cockpit/process.mjs`
- seam: ui
- bounded question: is the closed summary a phase state or a durable outcome?
- adjacent contracts: the closed stage rail; the exception block; the client dictionary.
- evidence seam: `buildProcessDetail` on a closed run with FINAL and a later gate failure.
- not in scope: run state, gate acceptance, or client copy.
- triggered policies: none: the cockpit contract is the change; no cross-cutting policy changes this fix

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: the closed branch of `summaryOf`
- discovery entry: the Process tab
- earliest capture layer: the summary derivation
