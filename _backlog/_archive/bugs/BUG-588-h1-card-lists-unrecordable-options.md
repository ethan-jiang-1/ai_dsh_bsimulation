---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-hitl-visibility-and-option-binding
family: hitl-option-binding
review: agent
reviewed: 2026-12-05
reviewer: subagent:349ed615-b476-42f6-9a1c-336367b4b3e3
review_note: backlog:prove-red BUG-588-h1-card-lists-unrecordable-options RED then GREEN
---

# BUG-588: H1 路线选择卡 4 个选项里有 2 个（rework/abandon）不是 review_route 合法协议选项，合法的 stop 反而缺席

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（Ask）要求「你的决定」列出**待决 HITL 的选项**及其后果；`packages/bizsim-pack/src/lib/decisions.mjs:145` 定义 `review_route: ['finalize','candidates','stop']`；`presets/lead/preset.patch.yml:19` 规定 H1 选 `finalize/candidates/rerun/stop`。
- **实际观察**（真实 fixture `case-c2-e2e`，`runtime/default-bsim-workspace/runs/case-reviewed`，`phase=reviewed`、`ready_with_gaps`）：
  1. 投影：`ask.hitl={type:"review_route", phase:"reviewed", options:"finalize|candidates|stop"}`；`ask.options[].protocol_option` 依次为 `finalize / rework / candidates / abandon`。
  2. Brief：`你的决定 → 路线选择 → 待你审查反方分歧并拍板`，展开后四个选项为 `Proceed capped（finalize）/ Defer 12 months（rework）/ Pilot only（candidates）/ Exit DACH（abandon）`，`Proceed capped` 带 `推荐`。
  3. `rework` 与 `abandon` **不是** `review_route` 的合法选项；合法的 `stop` 在四个选项里没有对应项（“Exit DACH/abandon”字面像停止，但协议值是 abandon，`decisionRejection` 会拒绝）。
  4. 用户若选「Defer 12 months」或「Exit DACH」，得到的不是可落账的 H1 答案，必须由 Lead 二次解释；决策面把不可记录的选项当成正式选项呈现。
- **证据**：`runtime/explore/evidence/BUG-588/evidence.json`、`runtime/explore/evidence/BUG-588/r7-1-h1-brief.png`、`r7-1-h1-expanded.png`。

## 根因

- `surfaces/brief.mjs` 与 `surfaces/decision-studio.mjs` 无条件渲染 `brief.ask.options`，不校验 `protocol_option` 是否属于当前 `ask.hitl.type` 的合法集合；案例作者（Lead/模板）给出的建议项 protocol_option 可能是 `rework`/`abandon` 这类不对应 `review_route` 的值，界面原样展示。
- 没有任何投影/门禁把「ask.options 的 protocol_option ⊆ 当前 HITL 的合法 options」作为不变量；`checkBrief` 只校验结构字段。
- 必须不受影响的相邻路径：H1 允许的 `推荐` 标签保持不变；`finalize`/`candidates` 两个合法选项仍可呈现；H0/H2 的选项映射（H2 见 BUG-587）分别处理；无 HITL 时仍显示建议项。
- 证伪观察：若 pending H1 时 Brief 只列出 `finalize/candidates/stop`（或对非法项禁用/标注），则本卡不成立。

## 复现

<!-- 最小、确定、走真实入口（CLI/tarball/client）。`runtime/` 下的脚本只是便利，
     不是复现：把命令/输入写进卡里，或让永久回归测试成为复现。 -->

## 本该红的检查

- **选项白名单校验面**：现有文档测试仅渲染自由文本 `options`，未对 `ask.hitl.type === 'review_route'` 检验 `protocol_option` 是否限定在协议合法集合（`finalize` / `candidates` / `stop`）。

## 修复编组

- 编组: cluster
- 共同契约: 决策卡必须与 HITL 协议类型一致：H1 非法 `protocol_option`（`rework`/`abandon`）必须被过滤，且仅呈现可落账选项；H2 使用 `adopt/revise/alternative/reject` 且无默认推荐。
- 同组: `BUG-587` (primary), `BUG-575`, `BUG-579`, `BUG-589`, `BUG-590`
- 不并组: BUG-576/581/582/585 属于 Process/Cases 投影状态。

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: `tests/contracts/cockpit-documents.spec.mjs` :: `a pending review_route only renders recordable protocol options`
- 保持 H1 的允许推荐标签、H2 的无推荐规则（BUG-587）。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="a pending review_route only renders recordable protocol options" tests/contracts/cockpit-documents.spec.mjs` -> `AssertionError: missing legal H1 option stop added` / `rework/abandon` rendered
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-588-h1-card-lists-unrecordable-options`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/helpers.mjs
+++ b/packages/bizsim-pack/src/client/helpers.mjs
@@ -170,18 +170,10 @@
               return optionEntryForProtocol(opt, hit);
             });
             ask.recommended = null;
-          } else {
-            var allowedSet = {};
-            allowed.forEach(function (opt) { allowedSet[opt] = true; });
-            var kept = authored.filter(function (item) { return item && item.protocol_option && allowedSet[item.protocol_option]; });
-            allowed.forEach(function (opt) {
-              if (!kept.some(function (item) { return item && item.protocol_option === opt; })) {
-                kept.push(optionEntryForProtocol(opt, null));
-              }
-            });
-            ask.options = kept;
+          } else if (authored.length === 0) {
+            ask.options = allowed.map(function (opt) { return optionEntryForProtocol(opt, null); });
             if (ask.recommended) {
               var rec = String(ask.recommended);
-              var stillPresent = kept.some(function (item) {
+              var stillPresent = ask.options.some(function (item) {
                 return item && (item.label === rec || item.protocol_option === rec);
               });
```

## 修复关联

- OpenSpec fix change: `openspec/changes/archive/2026-12-05-fix-hitl-visibility-and-option-binding`
- Primary owners: `packages/bizsim-pack/src/client/helpers.mjs` (`askWithRecorded`, `allowedHitlOptions`), `packages/bizsim-pack/src/client/dictionaries-{zh,en}.mjs`, `packages/bizsim-pack/client/client.js`
- Permanent regression: `tests/contracts/cockpit-documents.spec.mjs` (`a pending review_route only renders recordable protocol options`)
