---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-580: 设置里选『自定义』但文本留空/失焦后，单选框仍勾选自定义、磁盘仍是 auto，且无任何提示

## 症状

- **契约要求**：`docs/architecture/cockpit.md`（Run settings）规定「Selecting `custom` opens a text field and never saves empty text (the route answers 400 `custom-requires-text` otherwise); every value resolves through `POSTURE_MAP` ... the entry reads `设置 · <pace>` from that cache ... so it never claims a pace the file does not have」；`openspec/specs/cockpit/projection/spec.md`（Run settings）要求界面反映磁盘落盘状态、保存失败/无效时回滚并明确提示。
- **实际观察**（真实 Chromium 打开 `case-rich` 只读查看器 → 右栏 `设置`）：
  1. 磁盘 `_run-settings.json` 为 `pace="auto"`；点 `档位 → 自定义` 后输入框为空。
  2. 不失焦直接点页面空白处（blur）：**没有**发出保存（磁盘仍 `auto`），但 `自定义` 单选框**仍为 `aria-checked="true"`**、蓝色高亮 + ✓ 保留。
  3. 同一屏左下角输入框的 `SettingsEntry` 却写 `设置 · 自动`；两者当场矛盾，且没有任何错误/说明（没有「请输入自定义档位」）。
  4. 用户若据此认为已切到自定义并关闭/刷新，下一次 H0 实际读到的是 `auto`。
- **证据**：`runtime/explore/evidence/BUG-580/evidence.json`、`runtime/explore/custom-empty2.png`。

## 根因

- `surfaces/settings.mjs` 的选项状态在本组件内乐观更新（点选即 `aria-checked=true`），空文本时 `saveSettingsDraft` 不发请求/被路由 400 拒绝后，没有把受控值回滚到 `persisted` 值，也没有把「空文本无效」呈现为错误；`SettingsEntry` 读的是另一个 cache（`persisted`），因此同屏两个值不一致。
- 必须不受影响的相邻路径：非空自定义文本失焦仍应保存；保存 500 时的回滚（BUG-571）保持；`evidence`/`output` 三组的 `自定义` 同样处理；`SettingsEntry` 不谎报。
- 证伪观察：若空文本失焦后单选框回到 `auto`（或明确显示「必填」且不声称已选自定义），则本卡不成立。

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
- 编组: solo
- 共同契约: 选项控件的勾选态必须与 `persisted` 值一致；无效草稿要么回滚，要么显式标错并拒绝声称已选。
- 不并组: BUG-571（POST 500 回滚已修）不同：本卡是空文本 400 的未覆盖路径；BUG-550（Enter 未保存）已修。

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: `tests/contracts/cockpit-documents.spec.mjs` :: `empty custom pace rolls the checked radio back to the persisted value`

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
