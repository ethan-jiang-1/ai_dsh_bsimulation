# Proposal: 2026-12-20-numeric-kernel-conformance

## Why

Round 1 的 C8 候选簇证明共享数值内核在边界输入上既会静默产出 `NaN`，也不再前后端等价：三期现金流收入 `1e307` 让 `min_cash=0` 而 `cumulative_net_cash=NaN`；服务端严格十进制解析接受千分位 `1,000` 但客户端 `Number()` 返回 null，客户端反而接受 `0x10`/`0b10` 而服务端拒绝；`formulaUnitError` 还放过跨币种、未知币种/量纲、以年计的 `lifetime_months` 与单边缩放单位。四条都违反 `artifacts/scenarios` 的同一数值/单位契约。

## 可观察断言

- 入口: `evaluateCashflowModel`、`computeMetric`、`computeWhatIfMetric`、`formulaUnitError`。
- 看到: 溢出的现金流拒绝为显式错误而不是 `NaN`/Infinity；前后端对 `1,000` 同为 10000、对 `0x10`/`0b10` 同为拒绝；四个跨单位输入返回结构化单位错误，合法 base/月单位继续通过。
- 反例: 恢复溢出的 `roundCashflow2`、恢复客户端 `Number(rawVal)` 或恢复任一旧单位检查，`tests/lib/method/round1-numeric-truth.spec.ts` 的命名回归变红。

## What Changes

- **Finite cashflow kernel**：`roundCashflow2` 在结果非有限时抛出 `cashflow arithmetic overflowed to a non-finite value`，任何溢出期不再产出静默 `NaN`。
- **One strict parser in shared**：`parseStrictNumeric` 移到 `shared/what-if.ts`，`lib/calc.ts` re-export 保持兼容；`computeWhatIfMetric` 改用同一解析器，与服务端共享十进制/千分位/非十进制拒绝规则。
- **Unit validation**：runway 要求已声明的币种可识别、单边或双边缩放的 scale 一致；pinned money 输入必须命名预期币种与 base scale；`calc.ltv.v1` 的 `lifetime_months` 必须为 month(s)；补齐复数/别名（months、mo、years 等）的正规解析；允许原有 `EUR` 无期间与 `$100K` 对 `$10K/month` 的合法边界。
- 明确不做：不新增计算公式、不做自动币种换算或静默缩放；不改变合法输入的数值结果。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/shared/what-if.ts`, `packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts`, `packages/bizsim-pack/src/lib/calc.ts`, `packages/bizsim-pack/src/client/contract/what-if-calc.ts`, `tests/lib/method/round1-numeric-truth.spec.ts`, `tests/lib/README.md`
- Compatibility: 所有合法公式输入和既有合法单位格式保持；只拒绝之前错误接受的溢出/跨单位输入。`mo`/`months` 等既有有效单位继续被识别，避免误伤 slider 驱动。
- Acceptance: `tests/lib/method/round1-numeric-truth.spec.ts` 命名回归；既有 calc、multi-period-cashflow、simulation-methods 与 what-if contract 套件保持绿色。

## Decomposition

- source_issue: `BUG-850-cashflow-overflow-calc-differential-units`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: 一个 C8 数值内核差分契约：同一个 shared 公式/解析器/单位校验必须同时给 host 和 client 有限且等价的结果。
- not_split_because: 四条症状共用 `shared/what-if.ts` 的 parser 和 unit validator；拆开修复会再次让 host/client 两份解析/校验漂移。
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/shared/what-if.ts`
- seam: gate
- bounded question: host 与 client 是否对同一公式输入得到相同有限结果，并对同一单位错误一致拒绝？
- adjacent contracts: `artifacts/scenarios`
- evidence seam: `tests/lib/method/round1-numeric-truth.spec.ts`
- not in scope: protocol/evidence (E) 与 CLI/deployment/trace (G)
- triggered policies: `openspec/rejected/artifacts.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/shared/what-if.ts`
- discovery entry: `openspec/specs/artifacts/scenarios/spec.md`
- earliest capture layer: `tests/lib/method/round1-numeric-truth.spec.ts`
