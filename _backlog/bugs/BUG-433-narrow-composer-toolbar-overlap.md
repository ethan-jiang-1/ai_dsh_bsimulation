---
status: 调查中
opened: 2026-12-04
severity: P1
fix: none
family: none
---

# BUG-433: 390px narrow composer toolbar overlaps permission control and overflows card

## 症状

在真实 DSH Web GUI（1280×820 切换至 390×820 窄屏，中文空白 Lead 会话）下，组合器工具栏左排按钮溢出并发生物理重叠：
1. `[data-composer-card]` 横向溢出（实测 `scrollWidth = 333 > clientWidth = 295`，溢出 `38px`）。
2. `ImportFolderEntry`（「资料文件夹」按钮，rect `left: 147.02, right: 245.02`）与 DSH 原生权限控件（「完全权限」按钮，rect `left: 116, right: 160`）在水平方向发生 `13px` 重叠，遮挡交互区域。

违反契约：
- `openspec/specs/cockpit/ui/spec.md`（`390px` 窄视口下布局不得横向溢出或控件重叠）

## 根因

- **Trigger**：在 `390px` 窄屏空白 Lead 会话同时渲染 DSH 原生左排控件（`+`、权限模式）与 BizSim `conversation.input.left` 的两个 `bsim-toolbar-entry`（「资料文件夹」与「设置 · 自动 ▾」）。
- **Mechanism**：`ImportFolderEntry`（`packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`）与 `SettingsEntry`（`packages/bizsim-pack/src/client/surfaces/settings.mjs`）均设置 `white-space: nowrap; flex-shrink: 0`，占用约 `202px` 不可压缩宽度；DSH 输入工具栏左侧容器 `.tools` 在 `390px` 下无足够横向空间且未折行或折叠次级文案，导致子项溢出容器并与相邻控件重叠。
- **Owner**：`packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`、`packages/bizsim-pack/src/client/surfaces/settings.mjs`、`packages/bizsim-pack/src/client/shell.mjs`。
- **Boundary**：桌面宽屏（`1280px`）下保持单行紧凑对齐；窄屏下「资料文件夹」与「设置 · 自动」须保持可达且零重叠、零横向溢出。
- **Falsifier**：在真实 DSH 空白 Lead 会话将视口设为 `390×820`，验证 `[data-composer-card].scrollWidth <= clientWidth` 且所有工具栏按钮 bounding rect 互不相交。

## 复现

1. 启动隔离 dev GUI（`bash tools/dev/gui.sh --json`），在 Chrome 打开空白 Lead 会话。
2. 通过 CDP 将视口设置为 `390×820`。
3. 检查 `[data-composer-card]` 及其内部所有 `button` 的 `getBoundingClientRect()`：
   - `card.scrollWidth = 333`, `card.clientWidth = 295`
   - 权限按钮 `right = 160` > 资料文件夹按钮 `left = 147.015625`（重叠 `12.98px`）。

## 本该红的检查

`probes/e2e/dom-replay.mjs` 仅测了 `505px` Studio 文档与固定 HTML，未在真实 DSH `InputBar` 下测试 `390×820` 空白会话工具栏几何边界；`tests/contracts/cockpit-intake-concierge.spec.mjs` 未对 `ImportFolderEntry + SettingsEntry` 组合宽度做真实 CSS 容器测算。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: <solo | cluster>
- 共同契约: <one sentence; cluster only>
- 同组: <BUG-xxx, ...; cluster only>
- 不并组: <BUG-yyy: different contract; optional>

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: <file> :: <test title>

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
