---
status: 调查中
opened: 2026-12-04
severity: P2
fix: none
family: none
---

# BUG-434: Composer SettingsEntry pace menu overflows right edge of 390px viewport

## 症状

在 `390×820` 窄屏空白 Lead 会话中点击输入栏「设置 · 自动」旁的 `▾` 按钮展开快速档位菜单（`.bsim-pace-menu`）时，弹出菜单向右超出视口右边界（实测菜单 `left = 253.02, width = 152, right = 405.02 > innerWidth 390`），右侧 `15px` 被视口裁切。

违反契约：
- `openspec/specs/cockpit/ui/spec.md`（`390px` 视口下悬浮弹出层与页面布局保持零横向溢出）

## 根因

- **Trigger**：在 `390px` 窄视口打开 `.bsim-entry-split` 内的 `.bsim-pace-menu` 弹出菜单。
- **Mechanism**：`packages/bizsim-pack/src/client/shell.mjs` `.bsim-pace-menu` 硬编码 `left: 0; min-width: 140px;`，而 `SettingsEntry` 在工具栏靠右侧（`left ≈ 253px`），导致向左对齐展开的菜单超出 `390px` 右边界。
- **Owner**：`packages/bizsim-pack/src/client/shell.mjs`（`.bsim-pace-menu`）、`packages/bizsim-pack/src/client/surfaces/settings.mjs`。
- **Boundary**：桌面端与窄屏端弹出菜单均必须完整落在视口内，且按 `Escape` 或外部点击可关闭。
- **Falsifier**：`390×820` 视口下点击 `.bsim-pace-toggle` 后，`.bsim-pace-menu` 的 `getBoundingClientRect().right <= window.innerWidth`。

## 复现

1. 启动隔离 dev GUI 并以 Chrome `390×820` 视口打开空白 Lead 会话。
2. 点击 `.bsim-pace-toggle`（`▾`）。
3. 读取 `.bsim-pace-menu.getBoundingClientRect()`：`{ left: 253.015625, width: 152, right: 405.015625 }`，超出 `390px` 视口。

## 本该红的检查

<!-- P0/P1：这次漏掉了哪条检查面（空间/执行/类型/入口/断言/可见性），为什么它没红；
     没有就写 `none: this is a new face`。 -->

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
