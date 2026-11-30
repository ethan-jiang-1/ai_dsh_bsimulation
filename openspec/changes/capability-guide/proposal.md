# Proposal: capability-guide

## Why

新 change 的 capability 是作者按 discovery 协议**选**出来的，但本仓库没有一个醒目入口回答"怎么选、没有现成
capability 时怎么新建"：17 行 catalog 藏在 302 行桥接文档中部，根 entry chain 与 `openspec/` 顶层都不指向它；
"新建 capability"只有半句规则（"create a new capability only when no current owner exists"），没有可执行程序。
2026-11-30 用户拍板：落点取 `openspec/` 顶层 `CAPABILITIES.md`，17 行 catalog 随迁，`process` 闸门锚点与
repo-gates fixtures 同 change 更新；2026-11-30 重启落地。源卡：
`_backlog/issues/2026-11-30-capability-guide.md`。

## 可观察断言

- 入口: 根 `AGENTS.md` entry chain（fresh agent 第一跳）；`ls openspec/`；`pnpm verify` 的 `process` 门。
- 看到: `openspec/CAPABILITIES.md` 一个文件覆盖六块（一句话模型 / 决策流 / 新建程序 / 17 行 catalog /
  演进边界 / 运行时强制 vs 人工维护）；entry chain 一跳直达；catalog 与 `openspec/specs/`（含 active
  deltas）1:1；旧位置（issues-to-ops Step 2）变薄指针，config/schema/scaffold 提示全部指向新家。
- 反例: 删掉 `openspec/CAPABILITIES.md` 或从 entry chain 摘掉链接 →
  `tests/contracts/capability-guide.spec.mjs` 5 用例红；catalog 少一行 → `process` 门红
  （`CAPABILITIES.md capability map missing`）。

## What Changes

- 新建 `openspec/CAPABILITIES.md`：六块内容；17 行 catalog 与演进 9 步清单自 issues-to-ops Step 2 迁入；
  新增此前缺失的"新建程序"（四个正向信号、kebab-case 命名与垃圾桶名禁令、domain 放置与开新域门槛、
  Purpose 要求、catalog 行同一 change 同步、mechanics）。
- 布线：根 `AGENTS.md` entry chain 加 `[CAPABILITIES]`；`openspec/AGENTS.md` What lives here + Pointers；
  `openspec/methods/README.md` 加 Reference 行；issues-to-ops Step 2 改薄指针；
  `openspec/config.yaml` ×3、`openspec/schemas/bizsim/schema.yaml` 提示、`tools/openspec/new-change.mjs`
  脚手架提示改指新家。
- 闸门锚点迁移：`checks/gates/process.mjs` 的 `parseCapabilityCatalog` 从 issues-to-ops `## Step 2`
  改读 `openspec/CAPABILITIES.md` 的 `## Capability Catalog`；错误消息随文件名更新；
  `tests/checks/gates/repo-gates.test.mjs` fixtures 全部改写到新锚点（含 2 列 legacy、5 列 catalog、
  坏行 fail-closed、active delta 补行、嵌套路径缺行）。
- 决策登记：D152 一行；D150 的 home 链接改指 `CAPABILITIES.md`；`docs/glossary.md` 的 governance 指针
  补 `openspec/CAPABILITIES.md`（"capability" 是上游 OpenSpec 术语，不入 repo coined 词表）。
- 明确不做：不改 `openspec/specs/`、不动 change 生命周期与 review 规则本身、不新增 capability、
  不动 `_backlog/` 状态机、不迁 bug-fix.md、不改 `docs/reference/spec-trace.md` 的 requirement 行
  （无 spec delta）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none: 纯 docs/tooling 变更（`skip_specs: true`）——capability 的选择/新建是治理文档与闸门锚点，
  不是新的外部可观察产品行为。

## Impact

- Owner files: `openspec/CAPABILITIES.md`（新）, `AGENTS.md`, `openspec/AGENTS.md`,
  `openspec/methods/README.md`, `openspec/methods/issues-to-openspec.md`, `openspec/config.yaml`,
  `openspec/schemas/bizsim/schema.yaml`, `tools/openspec/new-change.mjs`, `checks/gates/process.mjs`,
  `tests/checks/gates/repo-gates.test.mjs`, `tests/contracts/capability-guide.spec.mjs`（新）,
  `tests/contracts/README.md`, `docs/glossary.md`, `docs/reference/decisions.md`,
  `docs/reference/decision-homes.md`
- Compatibility: 无运行时行为变化；`pnpm verify` 的 `process` 门在新锚点上保持 1:1 校验（实跑 PASS）；
  旧文档引用全部指向新家，无死链。
- Acceptance: 新用例 5/5 先红后绿；repo-gates fixtures 48/48 绿；`pnpm verify` + `pnpm test` 绿。

## Decomposition

- source_issue: `2026-11-30-capability-guide`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: 用户已拍板的单一落点（`openspec/` 顶层 `CAPABILITIES.md`）+ catalog 随迁 + 闸门锚点迁移是同一文档/工具事务，1 个 docs/tooling change（skip_specs）
- not_split_because: 新指引与其全部引用点、锚点是同一事务的最小 diff——分开落地会让中间态出现两份 catalog 或断锚
- landing_order: 1/1

## Change Focus

- primary owner: `openspec/CAPABILITIES.md`
- seam: gate
- bounded question: capability 目录与选择/新建程序的唯一家在哪、`process` 门从哪读它——答案：
  `openspec/CAPABILITIES.md`（用户 2026-11-30 拍板），闸门锚点同步迁移。
- adjacent contracts: issues-to-ops 的 Step 2.5/Step 3-5 与 bug-fix（不碰）；D150 的 5 域 17 能力结构
  （结论不变，只改 home 链接）；openspec:check 的形状校验（不碰）。
- evidence seam: `tests/contracts/capability-guide.spec.mjs`（结构/可达性/无旧引用）+
  `tests/checks/gates/repo-gates.test.mjs`（闸门锚点的 fail-closed 行为）。
- not in scope: `openspec` CLI 上游能力（RENAMED 等仍无）；controlled rebaseline 流程本身（只迁移描述）；
  pack 交付面。
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/CAPABILITIES.md`
- discovery entry: 源卡推敲（9 处材料盘点 + 用户拍板）→ issue change；根 AGENTS.md entry chain
- earliest capture layer: `pnpm test:spec` 的 capability-guide（spec 车道）+ `tests/checks` 车道的 repo-gates
