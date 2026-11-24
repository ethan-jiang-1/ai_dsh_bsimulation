# Proposal: compass-gate-line

## Why

- `BUG-280`: `nextGate`/`reviewedGate` hand-listed the gates in `navigation.mjs`, and the list had drifted: since the brief gate exists, the compass Gate line omitted `brief`, so the reader was told a smaller gate set than `bsim advance` would actually run.
- Shared contract: the compass names exactly the gates the gate owner computes — one list, no second copy.

## 可观察断言

- 入口: `bsim status` / `deriveCompass` 的 `- Gate:` 行
- 看到: `nextGate`/`reviewedGate` 的 gates 与 `phaseGates(run_type, target)` 逐项相等（含 `brief`）；短案例与长案例都对。
- 反例: 回退任一硬编码列表，`the compass Gate line names exactly the gates phaseGates returns` 立即变红。

## What Changes

- `packages/bizsim-pack/src/lib/navigation.mjs`: 五处 gate 列表改为 `phaseGates(state.run_type, target)`。
- `tests/lib/run/state.e2e.mjs`, `tests/lib/run/navigation.e2e.mjs`: 一个永久回归 + 旧期望对齐到图。
- 明确不做：不改 `phaseGates` 的图、不改 compass 的其它行、不改 `advance` 的执行路径。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run-gates`: the compass Gate line is derived from the gate owner.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/navigation.mjs`, `tests/lib/run/state.e2e.mjs`, `tests/lib/run/navigation.e2e.mjs`
- Compatibility: every gate list now matches the executed set.
- Acceptance: the run/CLI/cockpit suites, `backlog:prove-red BUG-280`, `verify:fast`.

## Decomposition

- source_issue: `BUG-280-compass-gate-line-omits-brief`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one card, one invariant: one source for the gate list.
- not_split_because: one function family.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/navigation.mjs`
- seam: gate
- bounded question: Does the compass name exactly the gates `phaseGates` returns?
- adjacent contracts: `phaseGates`, `nextGate`, `reviewedGate`.
- evidence seam: `tests/lib/run/state.e2e.mjs`, `tests/lib/run/navigation.e2e.mjs`
- not in scope: the gate graph itself.
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/navigation.mjs`
- discovery entry: `tests/lib/run/navigation.e2e.mjs`
- earliest capture layer: `tests/lib/run/state.e2e.mjs` (`e2e`)
