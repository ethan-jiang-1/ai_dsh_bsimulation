---
status: 修就绪
opened: 2026-12-06
severity: P1
fix: none
family: none
---

# BUG-599: 立项待确认案件在右栏、进度条与决策台回退为原始 case-* 目录名

## 症状

违反 UX v8 `desk-commercial-language-and-closures`（AC4 / `openspec/specs/cockpit/ui/spec.md`：`commercial headlines over raw case-* slugs`）与 `Cases` 页已对齐的商业语义显示。

在真实 DSH Web 页面打开尚处于 `H0` 待确认（`RUN.md` 问题尚未确认、为 `(H0 pending)`）的案件（如 `case-notready` / `case-intake`）时：
- 在「案件」列表页（`Cases`）：卡片显示商业人话 **`立项待确认`**（`cases.pendingQuestion`）。
- 点开该案件进入工作区后（实际观察到的实时页面截图）：
  - 右栏 `CockpitHub` 顶栏显示：`BizSim  压力测试 · case-notready`
  - 输入卡上方 `CaseProgressDock` 显示：`case-notready  未就绪  立项确认`
  - 若切换到 `DecisionView`，顶部同样退回原始 `case-notready` 目录名，而非「立项待确认」。

## 根因

- **Trigger**：案件 `RUN.md` 尚无已确认的商业问题（`readQuestionSafe(runDir)` 返回 `'(H0 pending)'` 或空）。
- **Mechanism**：[packages/bizsim-pack/src/cockpit/projection.mjs](../../packages/bizsim-pack/src/cockpit/projection.mjs) 将 `rawQuestion === '(H0 pending)'` 规范化为 `run.question = null`，而客户端只有 [packages/bizsim-pack/src/client/cases.mjs](../../packages/bizsim-pack/src/client/cases.mjs) 的 `caseQuestion(t, q)` 将空值 / `'(H0 pending)'` 映射为 `tr(t, 'cases.pendingQuestion')`（「立项待确认」）。[cockpit-hub.mjs](../../packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs)（`caseLabel`）、[ambient.mjs](../../packages/bizsim-pack/src/client/surfaces/ambient.mjs)（`caseHeadline`）与 [decision-studio.mjs](../../packages/bizsim-pack/src/client/surfaces/decision-studio.mjs) 全部只判断 `p.run.question.trim()`，为空时直接回退为 `p.run.id`（原始 `case-*` 目录名）。
- **Boundary**：已填写商业问题的案件继续优先展示 `p.run.question`（`title` 悬停保留 `p.run.id`）；未绑定案件或无 `p.run` 状态继续展示空态提示，不影响 `projection.mjs` 只读契约（`run.question` 仍可保持 `null` 或由客户端共享 `caseQuestion` 兜底，但需注意已有 `cockpit.e2e.mjs` 对 `run.question` 断言的兼容性）。
- **Falsifier**：打开 `case-notready`（`RUN.md` 无已确认问题）进入活跃会话，若右栏顶栏或 `CaseProgressDock` 仍出现 `case-notready` 主标题而非 `立项待确认` / `Pending H0 confirmation`，即证实缺陷仍存在。

## 复现

1. 在包含 `case-notready`（`RUN.md` 含 `(H0 pending)` 或未填问题）的工作区启动 DSH Web。
2. 在「案件」列表观察该案件标题显示为「立项待确认」。
3. 打开该案件后，观察右栏顶栏出现 `压力测试 · case-notready`、输入卡上方进度条出现 `case-notready`，均暴露内部目录 slug。

## 本该红的检查

- **缺失面（断言 / 用例）**：`tests/contracts/cockpit-client.spec.mjs` 仅用手工构造的 `run: { id: 'case-alpha', question: 'Should Alpha...' }` 测试商业标题优先逻辑，未覆盖 `run.question === null`（`H0` 尚待确认的真实 `case-notready` 投影）场景。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract
- 同组: none
- 不并组: 与 BUG-595/BUG-596/BUG-597/BUG-598/BUG-600/BUG-601 分属不同契约家族。
- rejected 检查: R-037（不改只读投影契约）、R-042（复用双语字典 `cases.pendingQuestion`，悬停 `title` 保留内部 slug）、R-043（走 rolldown 构建）。

## 修好判据

- 永久回归: tests/contracts/cockpit-surface-parity.spec.mjs :: pending-H0 cases display commercial pendingQuestion instead of raw case-* slug across CockpitHub, ambient dock/chip/card, and DecisionView
- Boundary：已有明确商业问题的案件优先显示 `run.question` 并把 `run.id` 放在 `title` 悬停提示；`projection.mjs` 对无问题案件的行为不破坏现有 `cockpit.e2e.mjs`。

## 红绿证据

<!-- 已落修时补齐 -->

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs`
- `packages/bizsim-pack/src/client/surfaces/ambient.mjs`
- `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`
- `packages/bizsim-pack/src/client/cases.mjs`
- `tests/contracts/cockpit-client.spec.mjs`
