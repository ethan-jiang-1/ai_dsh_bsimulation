# Proposal: pack-hides-tab-chrome

## Why

业务读者在 dev GUI 的会话页看到三个标签：`对话 / 轨迹 / 决策`。点开 `轨迹` 是面向工程师的
DSH harness 账本（turn/step 事件、工具调用、token 与耗时）——用户原话："界面上的轨迹……是面向程序员的
DSH harness 轨迹，对商业人员没有任何用处"。产品的既有契约（归档 change `2026-11-02-pack-hide-trajectory`：
"A dedicated profile hides the host Trajectory tab … the product's own profile does not show it"）在 0.4.0
把隐藏行从"每个 profile 的 setup 写入"迁到包层 `cordis.patch.yml` 时，`ui-trajectory` 没有被带过去：
包层只隐藏了四个同类 chrome 行，`uninstall.mjs` 的 `legacyRows` 还在按 0.3.x 原文删除该行。2026-11-30 的
5 域 rebaseline 之后该 requirement 也不再在 `openspec/specs/platform/deployment/spec.md` 里，组合契约测试
的断言又是从 patch 抄的清单——契约丢失且无第二条防线。源卡：`_backlog/bugs/BUG-324-trajectory-tab-in-business-ui.md`。

## 可观察断言

- 入口: dev GUI 会话页的标签栏（真实 Web 会话；卡内 `## 复现` 记录了 2026-11-30 的实拍）。
- 看到: 组合出的 BizSim profile 里 `ui-trajectory` 与其余四个 chrome 行同为 `disabled: true`；`对话`、右栏 Cockpit、工作区/侧栏照常；用户 profile patch 写 `- id: ui-trajectory` + `disabled: false` 能恢复标签。
- 反例: 从包层删掉该行 → `tests/contracts/dsh-bundle-composition.spec.mjs :: the composed BizSim profile hides every non-business chrome row, ui-trajectory included, and a user patch re-enables it` 红。

## What Changes

- `packages/bizsim-pack/cordis.patch.yml`：chrome 隐藏块新增 `- id: ui-trajectory` + `disabled: true`，注释把 Trajectory 计入同一类。
- `platform/deployment`（经 delta）：恢复并改写丢失的条款——"The pack bundle patch hides host-only tab chrome"（owner 从 setup 行迁到包层，符合 0.4.0 的"setup 不写 profile patch"契约）。
- `tests/contracts/dsh-bundle-composition.spec.mjs`：新增类级用例（五个 chrome 行全隐藏 + 业务面保持 + 用户 patch 复启 `ui-trajectory`）；既有抄清单断言保留不动（它仍然真）。
- 明确不做：不动 `legacyRows`（0.3.x 遗留行的幂等删除已由既有测试覆盖）；不改 setup/doctor 的"不写 profile patch"契约；不禁任何 host agent tool 或 CLI 路径；不隐藏 `ui-conversation`/`ui-sidebar`/`ui-sidebar-right`/`ui-workspace`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `platform/deployment`: 恢复 rebaseline 中丢失的条款——包层（而非 setup 行）负责隐藏 host-only tab chrome，含 `ui-trajectory`；用户 patch 永远可复启。

## Impact

- Owner files: `packages/bizsim-pack/cordis.patch.yml`, `tests/contracts/dsh-bundle-composition.spec.mjs`, `checks/test/suite-census.json`
- Compatibility: 运行中的旧 profile 不受影响（行随下一次 pack 安装/组合生效）；用户仍可用 profile patch 复启任何隐藏行；`bsim uninstall --legacy-rows` 行为不变。
- Acceptance: 新用例先红后绿；`pnpm backlog:prove-red BUG-324-trajectory-tab-in-business-ui` 红→绿；`pnpm verify` + `pnpm test` 绿。

## Decomposition

- source_issue: `BUG-324-trajectory-tab-in-business-ui`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one contract — the product's composed profile hides host-only tab chrome; 1 card, one landing
- not_split_because: 一行 patch + 一条恢复的条款 + 一个类级用例是同一契约事务的最小 diff
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/cordis.patch.yml`
- seam: ui
- bounded question: 谁拥有"业务 profile 隐藏 host-only 标签"这条事实——setup 行（0.3.x）还是包层 patch（0.4.0+）？答案：包层，与 `c3896ef0` 的"setup 不写 profile patch"契约一致。
- adjacent contracts: `bsim setup` 的 "SHALL NOT edit profile patches"（不碰）；`uninstall --legacy-rows` 的幂等删除（不碰）；`cockpit-copy` 的双语字典（本变更不新增用户可见字符串）。
- evidence seam: `tests/contracts/dsh-bundle-composition.spec.mjs`（真实 `cordis-plugin-include` 组合，in-process）
- not in scope: 对话流内的工程动作卡（BUG-328，另一面）；host tab 本身的安装性（保留）；locale 行为。
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface
- approver:
- date:
- decision: approved
- conditions:
- decision_id:

## Routing

- class: contract
- single home: `packages/bizsim-pack/cordis.patch.yml`
- discovery entry: BUG-324 卡 → fix change；dev GUI 会话页标签栏
- earliest capture layer: `pnpm test:spec` 的 dsh-bundle-composition（spec 车道，真实 Loader 组合）
