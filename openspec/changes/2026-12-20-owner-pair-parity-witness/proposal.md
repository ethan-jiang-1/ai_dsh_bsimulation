# Proposal: 2026-12-20-owner-pair-parity-witness

## Why

Round 1 的 818/838/842/850/856 都来自同一条规则在两个 owner 各自正确：三套 Shell 解析器、writer 与 gate、CURRENT 与状态、host/client 数值计算、navigation 与 structure gate。单侧测试各自是绿的。`tests/contracts/cockpit-charts-whatif.spec.ts` 只有几个数值例子，navigation 也只有单个 v8 `nextGate` 对比；没有可被下一次直接复用的同语料 witness，也没有可查的 owner-pair 地图。

## 可观察断言

- 入口: `pnpm test:spec` 里的 `tests/contracts/owner-pair-parity.spec.ts`，以及 `docs/engineering/testing.md` 的 Owner-pair witnesses 表。
- 看到: 对全部 `SHARED_FORMULAS` 公式，host 与 client 对同一合法/非法数字串给出同一接受/拒绝与同值；对全部 `RUN_TYPES` × 可推进 phase × 各 schema version，`nextGate().gates` 与 `phaseGates(..., version)` 完全一致，v8 不含 v9 的 `brief`；测试地图列出这些 witness。
- 反例: 让 `nextGate` 不再透传 `state.run_schema_version`（或 client 改回 `Number` 解析）会让对应测试变红；恢复后变绿。

## What Changes

- 新增 `tests/contracts/owner-pair-parity.spec.ts` 两条 owner-pair witness：host/client 全公式严格数字语料，navigation/phaseGates 的 run type × phase × schema version 矩阵。
- `tests/contracts/README.md` 的 suite 数/条目与 `docs/engineering/testing.md` 的「Owner-pair witnesses」地图同步。
- 明确不做：不改运行时代码，不新增 gate 或独立 registry；不复制已有 roundtrip/e2e 资产，只在表中指向它们。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `tests/contracts/owner-pair-parity.spec.ts`, `tests/contracts/README.md`, `docs/engineering/testing.md`
- Compatibility: 纯测试资产与文档；不改任何运行时代码、不新增 gate/schema。
- Acceptance: 新 suite 2/2 通过；`tests/contracts/README`/`docs/engineering/testing` 契约与 `doc-structure` 通过；`pnpm test:spec` 与 `pnpm verify` 保持 PASS。

## Decomposition

- source_issue: `2026-12-20-owner-pair-parity-witness`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: 一个 owner-pair test-asset unit：两条 witness 加一张测试地图。
- not_split_because: 它们共享「同一规则两端同一语料」的验收方式和一个 suite；拆开会再把 owner-pair 降为口号。
- landing_order: 1/1

## Change Focus

- primary owner: `tests/contracts/owner-pair-parity.spec.ts`
- seam: gate
- bounded question: 同一规则的两个 owner 是否被同一份语料断言，而不是各测各的？
- adjacent contracts: `artifacts/scenarios`, `run/gates`
- evidence seam: `tests/contracts/owner-pair-parity.spec.ts`
- not in scope: shell 解析器重构、真实 DSH 录制、额外 harness/registry
- triggered policies: `openspec/rejected/repo.md` R-049/R-052 (checked; no new rejected route)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `tests/contracts/owner-pair-parity.spec.ts`
- discovery entry: `docs/engineering/testing.md#owner-pair-witnesses`
- earliest capture layer: `tests/contracts/owner-pair-parity.spec.ts`
