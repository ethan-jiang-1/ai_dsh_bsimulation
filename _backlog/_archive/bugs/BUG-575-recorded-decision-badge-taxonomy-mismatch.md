---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-hitl-visibility-and-option-binding
family: hitl-option-binding
review: agent
reviewed: 2026-12-05
reviewer: subagent:349ed615-b476-42f6-9a1c-336367b4b3e3
review_note: backlog:prove-red BUG-575-recorded-decision-badge-taxonomy-mismatch RED then GREEN
---

# BUG-575: 『✓ 已记录』仍永不出现：recorded 是 candidate_disposition（adopt），与 ask.options 分类法不匹配

## 症状

- **契约要求**：`docs/architecture/cockpit.md`（Ask options）规定右侧栏 ask 必须给「每一个选项的标签与后果」并**标记推荐项与已记录项**（"the sidebar ask lists every option's label and consequence, tags the recommended and recorded ones"）；`openspec/specs/cockpit/ui/spec.md` 的 Ask 契约同义。`primitives.mjs` 的 `AskOptions` 渲染 `✓ 已记录`（`view.recorded`），由 `askOptions()` 的 `recorded === label || recorded === protocol_option` 决定是否打标。
- **实际观察**（真实 Chromium 访问隔离 dev GUI，逐卡核对 `/bizsim/projection` 响应）：
  1. 打开 `case-rich`（closed，DEC-004 `candidate_disposition=adopt`）→ 右侧栏 `简报` → `你的决定`：4 个选项（`proceed_capped` / `defer` / `narrow` / `stop`）只显示 `推荐`，**没有任何 `✓ 已记录`**。
  2. projection 的真实读数：`ask.options[].protocol_option = proceed_capped|defer|narrow|stop`，而 `ask.recorded = { option: "adopt", owner: "operator" }`。`'adopt'` 既不是任一 label，也不是任一 `protocol_option`，因此 `AskOptions` 的匹配恒为 false。
  3. 全量扫描 8 个 run：`case-rich`、`case-symlink`、`case-malformed`、`case-legacy` 均有 `ask.recorded.option = "adopt"`，而它们的 `ask.options` 分别是 `proceed_capped|defer|narrow|stop` 或空数组；**没有任何一个 run 的 recorded 能匹配 ask 选项**，即 `✓ 已记录` 在当前数据模型上**不可能渲染**。BUG-565 只修了字段来源（`p.ask.recorded`），未修两个分类法之间的映射。
  4. 同屏 `下一步: 无需你操作` 暗示案件已拍板，但用户在选项列表里看不到哪个方案被正式记录、由谁记录、备注是什么。

## 根因

- 宿主 `projection.mjs` 把 `ask.recorded` 定义为 **latest `candidate_disposition`**（`adopt` / …），而 `ask.options` 来自 `assessment/DECISION.json` 的**建议选项**（`proceed_capped`…）。两者是不同分类法（建议 vs 路线决定）。
- 客户端 `helpers.mjs::askOptions` 只在 `recorded === label || recorded === protocol_option` 时打标，因此「adopt」永远无对应项；`recorded.owner/note` 也没有任何独立展示位。
- 必须不受影响的相邻路径：`p.ask.hitl` 的 pending 决策块（帧定/授权/路线/candidate_disposition）仍应单独呈现；`decisionDocument` 与 `briefDocument` 的 `推荐` 标记不变；`case-c2-e2e` 这种没有 recorded 的 run 不得凭空出现已记录。
- 证伪观察：若任一真实 run 的 `ask.recorded.option` 出现在其 `ask.options[].protocol_option`/label 中并成功渲染 `✓ 已记录`，则本卡不成立。

## 复现

1. `bash tools/dev/gui.sh --json`，打开隔离 dev GUI。
2. 左栏 `案件` → `case-rich` → `打开`。
3. 右栏 `简报` 滚动到 `你的决定`：4 个选项均无 `✓ 已记录`。
4. 页面内 `fetch('/bizsim/projection?run=.../runs/case-rich')`：`ask.recorded.option === 'adopt'`，`ask.options` 为 `proceed_capped/defer/narrow/stop`。
5. 证据：`runtime/explore/evidence/BUG-575/evidence.json`。

## 本该红的检查

- **断言面**：`tests/contracts/cockpit-client.spec.mjs` 只断言 `view.recorded` 字符串存在，没有任何测试把**真实 projection 形状**（`candidate_disposition` 的 option）喂给 `askOptions` 并断言某一行被标记；`cockpit-documents.spec.mjs` 的 fixture 也未覆盖 recorded。
- 这是「数据形状 → 渲染条件」的断言缺口：字段存在 ≠ 该字段能与选项匹配。

## 修复编组

- 编组: cluster
- 共同契约: 决策卡必须与 HITL 协议类型及已记录决策一致：ask 的「已记录」要么匹配选项行，要么在 `AskOptions` 中作为独立已记录摘要行显式展示（含 owner/note），绝不静默丢失。
- 同组: `BUG-587` (primary), `BUG-579`, `BUG-588`, `BUG-589`, `BUG-590`
- 不并组: BUG-565（字段从未传入）为历史原因；BUG-572（置信度量纲）无关。

## 修好判据

- 永久回归: `tests/contracts/cockpit-client.spec.mjs` :: `recorded candidate_disposition renders as a recorded row instead of vanishing`
- 对 `case-rich` 的 projection：简报与 Decision Studio 都能让用户看到「已记录：adopt · operator」或等价映射，且 pending HITL 时不误标。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="recorded candidate_disposition renders as a recorded row" tests/contracts/cockpit-client.spec.mjs` -> `unmatched taxonomy recorded decision must render visibly instead of vanishing`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-575-recorded-decision-badge-taxonomy-mismatch`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/primitives.mjs
+++ b/packages/bizsim-pack/src/client/primitives.mjs
@@ -140,13 +140,5 @@ export function Tag(props) {
                 consequenceText ? React.createElement('div', { className: 'bsim-option-consequence' }, consequenceText) : null,
                 tags.length ? React.createElement('div', { className: 'bsim-option-tags' }, tags) : null));
           })));
-        if (view.unmatchedRecorded && view.recordedEntry) {
-          var recOpt = tr(t, 'hitl.option.' + view.recordedEntry.option, String(view.recordedEntry.option));
-          var recOwner = view.recordedEntry.owner ? tr(t, 'hitl.owner.' + view.recordedEntry.owner, String(view.recordedEntry.owner)) : '';
-          var recSummary = [recOpt, recOwner].filter(Boolean).join(' · ') + (view.recordedEntry.note ? ' — ' + String(view.recordedEntry.note) : '');
-          nodes.push(React.createElement('div', { key: 'recorded-summary', className: 'bsim-option-tags', style: { marginBottom: 6 } },
-            React.createElement(Tag, { tone: 'success' }, '✓ ' + tr(t, 'view.recorded')),
-            React.createElement('span', { className: 'bsim-note', style: { margin: 0 } }, recSummary)));
-        }
         var recommendedShown = view.items.some(function (item) { return item.recommended; });
         if (!recommendedShown) {
```

## 修复关联

- OpenSpec fix change: `openspec/changes/archive/2026-12-05-fix-hitl-visibility-and-option-binding`
- Primary owners: `packages/bizsim-pack/src/client/helpers.mjs` (`askOptions` `unmatchedRecorded`), `packages/bizsim-pack/src/client/primitives.mjs` (`AskOptions`), `packages/bizsim-pack/client/client.js`
- Permanent regression: `tests/contracts/cockpit-client.spec.mjs` (`recorded candidate_disposition renders as a recorded row instead of vanishing`)
- Preserved: `BUG-565` in-row recorded tagging when `recorded.option` matches an ask option
