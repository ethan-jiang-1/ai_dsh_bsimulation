---
status: 调查中
opened: 2026-11-27
severity: P2
fix: none
---

# BUG-305: 分屏窄右栏下 SegmentedTabs 折行与 SurfaceHeader 标题被截断为「过..」

## 症状

当右侧栏因打开子会话/文档分屏或窗口缩窄（如 `960×720` 分屏态）而变窄时：

1. 顶部 `SegmentedTabs` 第三项「推演设置」按钮高度撑大并**强制断字折行**成两行（「推演设」/「置」）；
2. `SurfaceHeader` 的主标题「过程」被挤压并**截断为「过..」**，与旁边的 `case-stress` / `未就绪` / `14小时前` 挤在同一行。

实测证据：`runtime/e2e/audit-r3/wave2b/08-decision-960x720-wide-table.png`。

## 根因

`packages/bizsim-pack/src/client/style.mjs` 中 `.bsim-seg-tab` 未禁止按钮文字换行或为窄宽栏配置紧凑内边距/溢出处理；`packages/bizsim-pack/src/client/primitives.mjs` `SurfaceHeader` 与 `shell.mjs` 将 `title`、`level`、`readiness` 与右侧 `asOf` 时间全部挤在单行 flex (`headerRow`) 中，在分屏窄栏宽（~280px）下强行收缩 `strong.bsim-header-title` 导致两字标题「过程」也被截成「过..」。

## 复现

1. 打开任意案件的右侧 `BizSim -> 过程`；
2. 点击一条角色子会话或证据文档在右侧分屏打开第二个窗格（或将浏览器视口调窄至 `960×720`）；
3. 观察左半右侧栏顶部的分段标签「推演设置」与标题「过程」。

## 本该红的检查

`tests/contracts/cockpit-shell.spec.mjs` 与 `probes/e2e/cockpit-shot.mjs` 未在「右侧栏分屏 + `960px` 视口」下检验 `.bsim-seg-tab` 单行高度一致性和 `SurfaceHeader` 标题不可被挤压为 `..`。

## 修复编组

- 编组: solo
- 共同契约: 在分屏或窄侧栏宽度下，`SegmentedTabs` 标签保持单行且 `SurfaceHeader` 允许元信息换行而不是将主标题截断成 `过..`。
- 同组: none

## 修好判据

- 永久回归: `tests/contracts/cockpit-shell.spec.mjs :: segmented tabs stay single-line and SurfaceHeader title wraps cleanly under narrow split pane`

## 红绿证据

- 先红: inspect `runtime/e2e/audit-r3/wave2b/08-decision-960x720-wide-table.png` -> `推演设\n置` wraps inside `.bsim-seg-tab` and `过程` truncates to `过..`
- 后绿: pending fix
- 变异: pending fix

## 修复关联

- `packages/bizsim-pack/src/client/style.mjs`
- `packages/bizsim-pack/src/client/shell.mjs`
- `packages/bizsim-pack/src/client/primitives.mjs`
- `tests/contracts/cockpit-shell.spec.mjs`
