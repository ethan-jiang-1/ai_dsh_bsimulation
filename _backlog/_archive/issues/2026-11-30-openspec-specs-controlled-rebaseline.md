---
status: 已结
opened: 2026-11-30
type: Task
review: agent
reviewed: 2026-11-30
reviewer: subagent:38a20261-93db-4231-86b0-de5b07d87e40
review_note: AC1: rebuilt openspec/specs into 5 domains / 17 nested caps / 138 reqs (max 17/cap, 1:1 with rebaseline-mapping.md); AC2: evicted 7 non-product rules, purged dead v0..v6/0.3.x/UI symbols, cleared LEGACY_SPEC_RATCHET={}; AC3: synced thin Catalog, 138/138 spec-trace.md, CHARTER, STATUS.md (v11/v7..v11), D150 + decision-homes, closed T-017, retired run-protocol-map.md, updated contract/carrier tests; AC4: openspec validate --specs --strict 17/17 PASS, verify:fast 21/21 PASS, test:checks 536/536 PASS, test:spec PASS, retired-entry-carrier PASS
---

# Issue: 存量 openspec/specs/ 受控重基线（5 域 17 能力两层嵌套、清退 7 条非产品需求与死版本）

## 问题与期望结果

当前 `openspec/specs/` 经 381 次归档迭代后膨胀至 13 域、327 条 Requirement、7,451 行，出现四类严重病灶（详见证据 [`rebaseline-mapping.md`](../../research/2026-11-30-openspec-specs-truth-and-governance/rebaseline-mapping.md)）：

1. 4 个巨兽（`run-protocol` 82 条、`cockpit` 77 条、`deployment` 38 条、`run-gates` 37 条）占 73% 篇幅，`T-017` 长期未执行；
2. 混入 7 条非产品需求（`run-gates` 5 条仓库 AST lint/`strictNullChecks`/`Bug-227..247` + `run-protocol` 2 条内部 TS 类型约定）与大量 React/CSS 内部实现符号；
3. 残留低于 `SUPPORTED_SCHEMA_MIN = 7` 的 `v0..v6` 与 `0.3.x` 死版本条款，`STATUS.md` 仍停在 `v10` 且挂着 `Current-spec debt`；
4. 扁平 13 域结构无力承载未来新增的 Preset/模式/工作台能力，且 `cockpit` 混装 Host HTTP 投影与 Client UI。

期望结果：按 OpenSpec 受控重基线流程，在 **零产品代码行为改动** 的前提下，将 327 条存量需求无损压实重整为 **5 域 17 能力两层嵌套基线（138 条高信噪比外部行为契约，单域 ≤17 条）**，同步全部锚点并清零 Issue 2 的临时存量棘轮。

## 当前情况

- 327/327 条逐条处置台账已完成程序化零遗漏核验，详见 [`rebaseline-mapping.md`](../../research/2026-11-30-openspec-specs-truth-and-governance/rebaseline-mapping.md)；
- 依赖 Phase 1（Issue 1 + Issue 2）先落地（提供递归扫描、反污染与容量门禁底座）。

## 未决问题

- 无未决问题（已获用户明确授权推进，本卡零运行时行为改动、不触碰人类商业决策边界，按 `CHARTER §6` D114 走 `class: contract` + `D150` 决策登记 + 独立 `subagent` 对抗审查全自动闭环）。

## 下一步

1. 转入 `待落地` 并创建 `openspec-specs-controlled-rebaseline`（`--no-spec`），登记 `D150`，按 `rebaseline-mapping.md` 执行 17 域受控重基线与全锚点同步。

## 方案与取舍

- **采用受控重基线（Controlled Rebaseline）而非巨型 delta merge**：OpenSpec 无 capability 级 rename，且当前 active changes = 0，一次性重建主 Spec 并登记迁移映射表、`STATUS.md` 纪元说明与 `decisions.md` 决策行是 OpenSpec 官方推荐的唯一干净路径。
- **采用两层 `<domain>/<capability>` 5 域 17 能力（`platform/`、`agent/`、`run/`、`artifacts/`、`cockpit/`）**：一次埋好长期柔韧增长底座，同时把最热的 `cockpit` 拆分为 `cockpit/projection`（6 条）与 `cockpit/ui`（11 条）。
- **只改 Spec/文档/追溯与测试路径，严禁混入产品运行时代码改动**：保证人工 Review 只需核对“是否遗漏任何真实外部契约”。

## 验收标准

- **AC1**：`openspec/specs/` 按 5 域 17 能力重建完成（`platform/{host-boundary,distribution,deployment}`、`agent/orchestration`、`run/{protocol,lifecycle,evidence,gates,legacy}`、`artifacts/{basis,scenarios,assessment,candidate-plan,expert-panel,decision-brief}`、`cockpit/{projection,ui}`），327 条存量需求按 `rebaseline-mapping.md` 全部处置完毕（`KEEP` 112 / `FOLD` 154 / `MOVE` 54 / `EVICT` 7 → 138 条，单域 ≤17 条）。
- **AC2**：彻底清除 7 条非产品内部门禁/类型规范、`v0..v6` 死版本语境、`0.3.x` 冗余过渡叙事及 React/CSS 内部符号；移除 Issue 2 临时存量棘轮后，全仓无例外通过容量与反污染门禁。
- **AC3**：同步更新薄 Catalog（`openspec/methods/issues-to-openspec.md`）、`docs/reference/spec-trace.md`（138/138 精准 1:1 映射）、`CHARTER.md`、`docs/reference/decision-homes.md`、`docs/architecture/*.md`、`openspec/changes/archive/STATUS.md`（修正 `v11`/`v7..v11`、结清 `Current-spec debt`、附旧→新路径对照）、`docs/reference/decisions.md`（新增 `D<n>`）及受影响合约测试；关闭 `T-017` 并退休 `run-protocol-map.md`。
- **AC4**：`openspec list --specs --json`、`openspec validate --specs --strict`、`pnpm openspec:check`、`pnpm verify:fast`、`pnpm test:checks`、`pnpm test:spec` 全绿，且经独立 `subagent` 对抗审查通过并归档。

## Change map

- change_count: 1
- changes: `openspec-specs-controlled-rebaseline`
- why_this_many: 存量 13 域 → 5 域 17 能力的受控重基线涉及跨路径迁入迁出与全仓锚点同步，必须作为 1 个原子受控重基线变更整体审查落地，不可拆分出半扁平半嵌套的中间断链状态。
- not_split_because: 路径迁移、需求折叠、Catalog 与 `spec-trace` 1:1 对齐、临时棘轮清零互为原子约束。
- landing_order: 1/1（Phase 2 第 1 步，在 Issue 1 & 2 之后、Issue 4 之前）

## 落地关联

- change: `openspec-specs-controlled-rebaseline` (archived 2026-11-30)
