---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-hitl-visibility-and-option-binding
family: hitl-option-binding
review: agent
reviewed: 2026-12-05
reviewer: subagent:349ed615-b476-42f6-9a1c-336367b4b3e3
review_note: backlog:prove-red BUG-587 RED then GREEN
---

# BUG-587: H2 采纳决定卡显示简报建议选项（proceed/defer/narrow/stop）而非 adopt/revise/alternative/reject，并给 Proceed capped 打『推荐』（H1 同根：rework/abandon 非法）

## 症状

- **契约要求**：
  - `packages/bizsim-pack/presets/lead/preset.patch.yml:19`：**H2（`candidate_disposition`：不设超时、不加 `(Recommended)`，推荐写正文）**；
  - `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md:8`：`candidate_disposition` on its own card（no timeout, no `(Recommended)` tag; the recommendation is in prose）；
  - `openspec/specs/cockpit/ui/spec.md`（Ask）：简报/侧栏的「你的决定」必须呈现该 HITL 的真实选项与后果；H2 的协议选项是 `adopt|revise|alternative|reject`。
- **实际观察**（真实 Chromium，合成合法状态 `case-h2`：case-rich 复制、`phase=reviewed`、`status=human_review_needed`、从 `decisions/DECISIONS.md` 删除 DEC-004 `candidate_disposition adopt`）：
  1. 投影：`readiness=ready_with_gaps`，`ask.hitl={type:"candidate_disposition", phase:"reviewed", options:"adopt|revise|alternative|reject"}`，`ask.recommended="Proceed capped"`，`ask.options` 仍是简报建议项 `Proceed capped / Defer 90 days / Narrow segment / Stop now`。
  2. Brief 渲染：`你的决定 → 采纳决定 → 待你审查反方分歧并拍板`，紧接着却是**建议选项列表**，并在 `Proceed capped` 上打 **`推荐`** 标签；`下一步: 待你决定：采纳决定`。
  3. 真实 H2 的四个选项（`adopt` / `revise` / `alternative` / `reject`）在 Brief 中**一个都没有出现**；用户看到的「推荐」恰恰是 H2 规则明令禁止的默认推荐。
  4. 用户若照着 Brief 回答「Proceed capped」，并不对应一个合法的 `candidate_disposition` 协议选项，必须依赖 Lead 二次解释；最终采纳决定的关键选择被藏起来了。
- **同根 H1 变体（真实 fixture case-c2-e2e）**：投影 `ask.hitl={type:"review_route", options:"finalize|candidates|stop"}`，而客户端渲染的建议项 `protocol_option` 为 `finalize / rework / candidates / abandon` —— `rework` 与 `abandon` **不是** review_route 的合法选项，合法的 `stop` 反而没有对应项。用户点「Defer 12 months」（rework）或「Exit DACH」（abandon）都无法按协议落账，必须由 Lead 二次解释；这与 H2 是同一根因（「你的决定」无条件复用 `brief.ask.options`，不按 `ask.hitl.type` 切换/校验）。
- **Decision Studio 同样缺失**：打开 `case-h2` 的 `决策工作台`（侧栏 Decision 视图）后，全文 `HUB contains 采纳决定: false`——工作室里**完全没有 pending H2 的类型/待办提示**，只有建议项与一个 `推荐`（`推荐 count: 1`）。也就是说，用户从「完整决策」入口阅读时，既看不到 H2 待办，也看不到 adopt/revise/alternative/reject。
- **证据**：`runtime/explore/evidence/BUG-587/evidence.json`、`runtime/explore/r5-2-h2.png`、`runtime/explore/r6-2-h2-studio.png`、`runtime/explore/r5-3-h1-options.mjs` 输出。

## 根因

- `surfaces/brief.mjs`（及 `surfaces/decision-studio.mjs`）在渲染「你的决定」时无条件使用 `brief.ask.options` / `brief.ask.recommended`，只在上面加 `hitl.<type>` 的类型标签（`采纳决定`）；没有按 `ask.hitl.type` 切换选项集，也没有对 `candidate_disposition` 抑制 `推荐` 标签。
- H2 的协议选项只存在于投影的 `ask.hitl.options`（字符串）与 `DECISION_OPTIONS.candidate_disposition`；客户端没有把它们转成带 label/consequence 的列表，也没有字典 copy。
- 必须不受影响的相邻路径：H0 `frame_run` / H1 `review_route` 的选项映射（建议项 protocol_option → 合法 H1 选项）仍工作；就绪但没有 HITL 的简报仍显示建议项的 `推荐`；`ask.hitl=blocked` 的下一步文案不变；H2 不设超时（聊天卡）不变。
- 证伪观察：若 pending H2 时 Brief 列出 `采纳/修订/替代/拒绝` 且不带 `推荐`（推荐只在正文），则本卡不成立。

## 复现

<!-- 最小、确定、走真实入口（CLI/tarball/client）。`runtime/` 下的脚本只是便利，
     不是复现：把命令/输入写进卡里，或让永久回归测试成为复现。 -->

## 本该红的检查

- **选项绑定/推荐规范面**：`tests/contracts/cockpit-documents.spec.mjs` 仅用合成 `ask` 测试 `noRecommendation`，从未传入 `ask.hitl.type === 'candidate_disposition'` 配合 `brief.ask` 建议选项，导致 H2 卡片漏透出采纳决定真实枚举与禁推荐约束。

## 修复编组

- 编组: cluster
- 共同契约: 决策卡（Brief / not_ready Brief / DecisionView / 沟通模板）必须与 HITL 协议类型及已记录决策一致：H2 `candidate_disposition` 固定使用 `adopt/revise/alternative/reject` 且无默认推荐（模板与渲染一致），H1 `review_route` 过滤非法选项，unmatched recorded 显式展示，not_ready 与 DecisionView 同步呈现待决 HITL cue。
- 同组: `BUG-587` (primary), `BUG-575`, `BUG-579`, `BUG-588`, `BUG-589`, `BUG-590`
- 不并组: BUG-576/581/582/585 属于 Process/Cases 投影真值，与 HITL 选项绑定与提示无关。

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: `tests/contracts/cockpit-documents.spec.mjs` :: `a pending candidate_disposition renders adopt/revise/alternative/reject without a Recommended tag`
- 保持 H1 review_route 的建议项映射、无 HITL 时的推荐标签、blocked 文案不变。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="a pending candidate_disposition renders adopt/revise/alternative/reject without a Recommended tag" tests/contracts/cockpit-documents.spec.mjs` -> `AssertionError: DecisionView H2 must include adopt`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-587-h2-card-shows-wrong-options-and-recommended`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/helpers.mjs
+++ b/packages/bizsim-pack/src/client/helpers.mjs
@@ -164,12 +164,6 @@
         var allowed = allowedHitlOptions(hitl);
         if (allowed.length > 0) {
           var authored = Array.isArray(ask.options) ? ask.options : [];
-          if (hitl.type === 'candidate_disposition') {
-            ask.options = allowed.map(function (opt) {
-              var hit = authored.find(function (item) { return item && item.protocol_option === opt; });
-              return optionEntryForProtocol(opt, hit);
-            });
-            ask.recommended = null;
-          } else {
+          if (hitl.type === 'review_route') {
             var allowedSet = {};
             allowed.forEach(function (opt) { allowedSet[opt] = true; });
```

## 修复关联

- OpenSpec fix change: `openspec/changes/archive/2026-12-05-fix-hitl-visibility-and-option-binding`
- Primary owners: `packages/bizsim-pack/src/client/helpers.mjs` (`askWithRecorded`, `allowedHitlOptions`, `optionEntryForProtocol`), `packages/bizsim-pack/src/client/dictionaries-{zh,en}.mjs`, `packages/bizsim-pack/client/client.js`
- Permanent regression: `tests/contracts/cockpit-documents.spec.mjs` (`a pending candidate_disposition renders adopt/revise/alternative/reject without a Recommended tag`)
