---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-578: 展开『查看全部选项』后焦点掉到 body，Escape 不收起折叠；键盘用户丢失位置

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（"Client uses DSH native primitives, brand identity, and accessible responsive layout"）规定可折叠 ask 选项必须暴露 `aria-expanded`，浮层/弹层需支持 Escape 关闭，布局与交互保持可访问；`docs/architecture/cockpit.md`（Ask options）要求超过三条的选项可折叠展开。
- **实际观察**（真实 Chromium 打开 `case-rich` 只读查看器，键盘操作）：
  1. 聚焦 `查看全部选项 (4)`（`aria-expanded=false`）按 Enter：第 4 项 `Stop now` 出现，替换按钮 `收起选项`（`aria-expanded=true`）出现，但 `document.activeElement` 变为 **`BODY`**；焦点既不在新按钮也不在第 4 项上，屏幕阅读器没有宣布展开结果。
  2. 再按 Escape：折叠**保持展开**；契约与 `aria-expanded` 语义预期可折叠/关闭。
  3. 键盘用户必须重新 Tab 穿过整页才能回到列表；在长简报中等于丢失位置。
- **证据**：`runtime/explore/sa-i18n/98-kbd-ask-expanded.png`、`99-kbd-ask-focus.png`（控制台无报错）。

## 根因

- `primitives.mjs` 的 `AskOptions` 用本地 `useState` 展开/收起：`onClick` 直接把触发按钮卸载（false 分支的 `showAll` 按钮消失、替换为 `showLess`），没有 ref/`focus()` 交接，也没有 `onKeyDown` Escape 处理；React 卸载当前聚焦元素后焦点回落到 `document.body`。
- 必须不受影响的相邻路径：`askOptions` 的折叠数量与 `aria-expanded` 值不变；鼠标点击展开/收起行为不变；无溢出/无重复 id。
- 证伪观察：若按 Enter 后 `document.activeElement` 是新 `收起选项` 按钮（或首个新选项），且 Escape 收起，则本卡不成立。

## 复现

<!-- 最小、确定、走真实入口（CLI/tarball/client）。`runtime/` 下的脚本只是便利，
     不是复现：把命令/输入写进卡里，或让永久回归测试成为复现。 -->

## 本该红的检查

<!-- P0/P1：这次漏掉了哪条检查面（空间/执行/类型/入口/断言/可见性），为什么它没红；
     没有就写 `none: this is a new face`。 -->

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster（与 BUG-577 同属「窄/键盘可达性」族，待第三轮统一编组）
- 共同契约: 任何会卸载当前焦点元素的展开/收起控件必须显式交接焦点，并支持 Escape 收起。
- 同组: BUG-577
- 不并组: 无（BUG-570 是分屏标签归属）。

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: `tests/contracts/cockpit-client.spec.mjs` :: `ask fold keeps focus on the replacement control and closes on Escape`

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
