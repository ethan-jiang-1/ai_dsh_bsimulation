---
status: 修就绪
opened: 2026-12-06
severity: P1
fix: none
family: none
---

# BUG-598: 默认 BizSim 工作区空置时污染单项目案件库（误报非案件与强制工作区标签）

## 症状

违反 [openspec/specs/cockpit/ui/spec.md](../../openspec/specs/cockpit/ui/spec.md) `Requirement: Cases hub lists, groups, previews, and opens cases read-only`：
> "hiding the workspace pill on single-workspace setups"

在全新环境启动 DSH Web 后，宿主自动创建并注册专属默认工作区 `default-bsim-workspace`（标题 `BizSim`）。当用户再打开自己的唯一业务项目目录 `project` 后进入「案件」页：
- 预期：用户只有一个包含商业案件的业务工作区 `project`，`Cases` 页面不应显示「另有工作区不是案件: 1」工程提示，且所有案件卡片应隐藏单工作区胶囊标签。
- 实际：因为空的 `default-bsim-workspace` 占用了第 1 个注册工作区槽位，页面顶部出现「另有工作区不是案件: 1」，且 `project` 下的**每一张案件卡片**都强行显示 `project` 工作区胶囊标签（`.bsim-case-ws-pill`），使 UX v8 `3/3` 的单工作区降噪失效。

## 根因

- **Trigger**：冷启动自动注册了空置的 `default-bsim-workspace`（尚无 `runs/`），随后用户添加唯一项目工作区。
- **Mechanism**：[packages/bizsim-pack/src/client/surfaces/cases.mjs](../../packages/bizsim-pack/src/client/surfaces/cases.mjs) 使用 `var showWorkspace = loaded.items.length > 1` 决定是否渲染 `.bsim-case-ws-pill`，且 `joinCases` 将尚未产生 `runs/` 的默认工作区计入 `notRun`（「另有工作区不是案件: 1」）。它没有按「实际含案件的项目工作区数量 `> 1`」或排除空置默认工作区来判断，导致所有仅使用一个自有项目的用户在新装环境下必然退化为“多工作区噪声态”。
- **Boundary**：当用户确实在**两个及以上不同项目工作区**中都拥有案件（或非空 BizSim 工作区 `> 1`）时，仍必须显示工作区胶囊标签以区分归属；空置 `default-bsim-workspace` 且用户自有目录确有非法 `runs/` 或非案件目录时的真实错误提示不受影响。
- **Falsifier**：注册 1 个空 `default-bsim-workspace` + 1 个含案件的项目工作区后渲染 `Cases`，若卡片中仍出现 `.bsim-case-ws-pill` 或页面出现「另有工作区不是案件」，即证实缺陷仍存在。

## 复现

1. 在干净 `DSH_HOME` 启动 `dsh --profile bizsim`（自动生成空 `default-bsim-workspace`）。
2. 通过 `bsim setup --workspace <project>` 或目录选择器接入 1 个含商业案件的项目目录 `<project>`。
3. 打开左侧「案件」页，页面显示 `另有工作区不是案件: 1`，且所有 `.bsim-case` 卡片均显示 `.bsim-case-ws-pill`（`project`）。

## 本该红的检查

- **缺失面（入口 / 断言）**：`tests/contracts/cockpit-cases-client.spec.mjs` 仅构造了手工单元素数组 `[ws]` 测试单工作区隐藏胶囊，未在真实 `default-bsim-workspace`（空）+ 单业务项目组合下校验 `Cases` 页面。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract
- 同组: none
- 不并组: 与 BUG-595/BUG-596/BUG-597/BUG-599/BUG-600/BUG-601 分属不同契约家族。
- rejected 检查: R-037（保持只读）、R-045（仍仅限已登记工作区，不扫描磁盘根目录）、R-046（在 66 插件运行时与纯逻辑单测中回归验证）。

## 修好判据

- 永久回归: tests/contracts/dsh-whole-client.vitest.ts :: Cases hides workspace pill and non-case noise when empty default-bsim-workspace coexists with one project workspace
- Boundary：当 `>= 2` 个工作区均包含案件时，卡片与详情页继续显示工作区胶囊以区分项目归属；普通非默认空目录仍准确计入 `notRun`；符号链接 `runs/` 仍被 400 拒绝。

## 红绿证据

<!-- 已落修时补齐 -->

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/cases.mjs`
- `packages/bizsim-pack/src/client/cases.mjs`
- `tests/contracts/cockpit-cases-client.spec.mjs`
