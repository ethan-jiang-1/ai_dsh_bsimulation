---
status: 已修
opened: 2026-12-07
severity: P1
family: cockpit-022-live-reactivity-and-feedback
fix: fix-cockpit-live-reactivity-and-feedback
review: agent
reviewed: 2026-12-07
reviewer: agent:antigravity
review_note: backlog:prove-red BUG-627-doc-actions-compact-menu-hides-copy-feedback RED then GREEN; archived with fix-cockpit-live-reactivity-and-feedback
---

# BUG-627: CaseDocActions compact menu closes immediately on Copy One-Pager with zero success or failure feedback

## 症状

在窄屏（`<= 480px`）或窄右侧栏文档预览窗格（`< 300px`，这是 `FINAL.md` 预览的常见宽度）下，`CaseDocActions` 切换为紧凑折叠菜单模式（`bsim-doc-actions-bar--compact`）。用户打开「操作 ▾」菜单点击「复制一页摘要」（`Copy One-Pager`）时，菜单立刻关闭，而按钮上永远只显示静态文字「操作 ▾」——无论复制成功（`copied`）、剪贴板失败（`failed`）还是文档为空（`empty`），界面上都**没有任何视觉或无障碍状态反馈**。

违反 `openspec/specs/cockpit/ui/spec.md`「Blank Lead Quickstart dock and case document actions stay scoped and draft-only」与可见操作反馈要求。

## 根因

`packages/bizsim-pack/src/client/surfaces/doc-actions.mjs:234-263` 中：
1. 点击 `menu-copy` 时立刻执行 `setOpenMenu(false); copyOnePager();`；
2. 紧凑态触发按钮（第 237 行）无条件渲染 `tr(t, 'docActions.menu')`，没有展示 `copyState`（`copied` / `failed` / `empty`），也没有在紧凑栏内渲染 `role="status"` 的反馈文本。

- Boundary：宽屏非紧凑模式原有「已复制 / 复制失败 / 无可复制内容」按钮反馈保持不变；紧凑模式在闲置时（`copyState === 'idle'`）仍显示简洁的「操作 ▾」且不撑破窄栏宽度；状态在原有超时后自动恢复 `idle`。
- Checked rejected：`R-001`、`R-042`。

## 复现

1. 在窄容器（`< 300px` 或 `<= 480px`）中挂载 `CaseDocActions`（紧凑模式），打开菜单点击 `menu-copy`；
2. 观察菜单立即关闭，栏内只剩静态「操作 ▾」，无「已复制」/「复制失败」/「无可复制内容」提示。

## 本该红的检查

`tests/contracts/cockpit-intake-concierge.spec.mjs` 仅在宽屏模式测试了 `CaseDocActions` 复制反馈，在紧凑模式只验证了菜单可开合而未验证点击复制后的状态反馈（场景覆盖缺失）。

## 修复编组

- 编组: cluster
- 共同契约: 驾驶舱次级面板、专家工具卡与文档操作栏必须对实时数据水合/推进保持响应式更新并向用户提供显式反馈
- 同组: BUG-625, BUG-626

## 修好判据

- 永久回归: `tests/contracts/cockpit-intake-concierge.spec.mjs` :: `CaseDocActions compact menu surfaces copied, failed, and empty feedback after menu closes`
- Boundary：闲置态保持简洁 `docActions.menu` 标签；宽屏按钮行为保持不变；状态提示带 `role="status"`。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="CaseDocActions compact menu surfaces" tests/contracts/cockpit-intake-concierge.spec.mjs` -> FAIL (`AssertionError: compact CaseDocActions must surface copied feedback after menu closes; actual "操作 ▾ "`)
- 后绿: `node --import ./checks/test/preload.mjs --test tests/contracts/cockpit-intake-concierge.spec.mjs` -> PASS (21/21)
- 变异: `pnpm backlog:prove-red BUG-627-doc-actions-compact-menu-hides-copy-feedback`

```diff
diff --git a/packages/bizsim-pack/src/client/surfaces/doc-actions.mjs b/packages/bizsim-pack/src/client/surfaces/doc-actions.mjs
--- a/packages/bizsim-pack/src/client/surfaces/doc-actions.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/doc-actions.mjs
@@ -235,9 +235,6 @@ export function CaseDocActions(props) {
         setOpenMenu(!openMenu);
       },
     }, tr(t, 'docActions.menu')),
-    copyStatus !== 'idle'
-      ? React.createElement('span', { className: 'bsim-note bsim-doc-actions-status', role: 'status', style: { margin: 0 } }, tr(t, copyLabelKey))
-      : null,
     openMenu
       ? React.createElement(DshMenuSurface, { className: 'bsim-doc-actions-menu' + (alignMenuStart ? ' bsim-doc-actions-menu--start' : '') },
         canBackToBrief
```

## 修复关联

- change: `fix-cockpit-live-reactivity-and-feedback`
- files: `packages/bizsim-pack/src/client/surfaces/doc-actions.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-intake-concierge.spec.mjs`
