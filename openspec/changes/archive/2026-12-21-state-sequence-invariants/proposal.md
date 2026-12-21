# Proposal: 2026-12-21-state-sequence-invariants

## Why

Round 1 的 BUG-839–843、851、855 都是「单条命令各自正确、连起来才成漏洞」：rerun 之后旧 receipt 仍被信任；reject 放在 approve 后面才暴露；H2 后 pending guard、review_route 的 compass/gate、retry 预算与第二次 request/header 都是序列语义。旧回归逐 bug literal，没有从 phase graph 生成序列的资产（Round 1 复盘 §5.4）。

## 可观察断言

- 入口: `pnpm test:spec` — `tests/lib/run/state-sequence-invariants.spec.ts`
- 看到: 12 个 seed 从 `TRANSITIONS` / `RUN_TYPES` 枚举出的 phase walk 每一步的 `deriveCurrent` / `nextGate` 与 `phaseGates` 一致；`rerun → present → publish` 与 `approve → reject → approve → block` 两条真实序列每一步后 CURRENT/compass/projection/gate 与 authored state 一致，旧 receipt/approval 失效，被拒绝的 publish 不留状态/磁盘变化。
- 反例: 把 publish 的 rerun watermark 关掉（`watermarkApplies = false`），`rerun → present → publish` 序列测试变红；恢复则绿。

## What Changes

- 新增 `tests/lib/run/state-sequence-invariants.spec.ts`：seeded phase-graph walk（枚举源 `PHASES` / `TRANSITIONS` / `RUN_TYPES`，12 个 seed，含 blocked/superseded/legacy v8 旁支）与两条研究点名的真实命令序列。
- 每步不变量 helper：`CURRENT.md === deriveCompass(runDir, state)`；`buildProjection(runDir)` 与 state 的 phase/status/revision 及 `phaseGates` 一致；`nextGate(state).gates` 与 `phaseGates` 一致；structure gate 的 Gate line 从 state 重推导。
- `tests/lib/README.md` suite 表与 `docs/engineering/testing.md` 增加 state-sequence invariants 入口。
- 明确不做：不改运行时；不覆盖研究列出的另外 4 条序列；不新建 gate / registry；不动 vendor。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `tests/lib/run/state-sequence-invariants.spec.ts`, `tests/lib/README.md`, `docs/engineering/testing.md`
- Compatibility: test/docs-only; no runtime behavior change.
- Acceptance: new spec; `pnpm test:spec`; `pnpm verify`.

## Decomposition

- source_issue: `2026-12-21-state-sequence-invariants`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: 一个 seeded 序列生成器与它的不变量断言是同一测试资产，不拆。
- not_split_because: 生成器与断言互为证据，拆开无法独立验收。
- landing_order: 1/1

## Change Focus

- primary owner: `tests/lib/run/state-sequence-invariants.spec.ts`
- seam: gate
- bounded question: 单命令各自正确但连成序列时，CURRENT/compass/projection/gate 与 authored truth 是否仍一致、失效证据是否真的失效？
- adjacent contracts: `tests/lib/run/round1-protocol-evidence.spec.ts`, `docs/engineering/testing.md`
- evidence seam: `tests/lib/run/state-sequence-invariants.spec.ts`
- not in scope: 运行时行为；研究里其余 4 条序列；新的 gate/registry
- triggered policies: `openspec/rejected/repo.md` R-049, R-052, R-053, R-057 (checked; no new rejected route)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `tests/lib/run/state-sequence-invariants.spec.ts`
- discovery entry: `docs/engineering/testing.md` (State-sequence invariants)
- earliest capture layer: `tests/lib/run/state-sequence-invariants.spec.ts`
