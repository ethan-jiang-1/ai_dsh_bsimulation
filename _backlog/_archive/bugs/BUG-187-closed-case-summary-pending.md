---
status: 已修
opened: 2026-11-21
severity: P2
fix: process-summary-outcome
review: agent
reviewed: 2026-11-22
reviewer: agent
review_note: self-review; backlog:prove-red BUG-187-closed-case-summary-pending RED (not ok 1 - a closed run with FINAL is summarized as delivered even after a gate exception) then GREEN; process tests 3/3; J10 deferred
---

# BUG-187: A closed, delivered case is summarized as '待关闭与交付' in the Process tab

## 症状

一个已关闭、FINAL 已存在的 run（`runs/l4-lead-20261028`，`phase: closed`，
`status: accepted_working_view`，`deliverables/FINAL.md` 存在）在「推演过程」页显示：

```text
阶段
立项   完成
已框定 完成
基准   完成
已模拟 完成
已评审 完成
候选   未走
已验证 未走
已关闭 阻塞
      待关闭与交付，最后一步校验未通过：修复后重跑
```

同一屏同时说「已关闭」和「待关闭与交付」，阶段圆点是红色「阻塞」，但案件其实已经
关闭并交付。`openspec/specs/cockpit/spec.md` 的
“The process tab narrates phases” 要求“one stage state per phase, a one-sentence
summary”，叙事必须自洽；当前摘要与阶段 rail 矛盾。

## 根因

触发：`phase === 'closed'` 的 run，最后阶段的 `state` 是 `current`（不是 `done`）。
机制：`packages/bizsim-pack/src/cockpit/process.mjs` 的 `summaryFor` 对 `closed` 分支写：

```js
if (phase.state === 'pending' || phase.state === 'current') return { key: 'closedPending' };
return present('final') ? { key: 'closedDelivered' } : { key: 'closedPending' };
```

终态阶段的 `current` 表示“流程走到这里”，不是“还没关闭”；代码把它当成 pending，
于是即使 FINAL 存在也永远落到 `closedPending`（字典 `待关闭与交付`）。后一次
`check:trace` 失败又把阶段标成 `blocked`，但摘要仍取 pending，二者叠加成
“已关闭 + 待关闭与交付 + 阻塞”的自相矛盾。
owner：`packages/bizsim-pack/src/cockpit/process.mjs`（closed 分支的 summary）。
boundary：真正尚未关闭的 closed `pending` 仍必须显示 `待关闭与交付`；没有 FINAL 的
closed run 仍应显示 pending；FINAL 存在且 `phase: closed` 的 run 应显示
`已关闭并交付`；后续 `check:*` 失败仍应作为 exception 呈现，但不能改写“是否已交付”。
证伪：若 `phase: closed` + FINAL 存在的 run 得到 `closedDelivered`，本判断不成立。

## 复现

只读投影：

```sh
node --input-type=module -e '
import path from "node:path";
import { buildProcessDetail } from "./packages/bizsim-pack/src/cockpit/process.mjs";
import { readState } from "./packages/bizsim-pack/src/lib/state.mjs";
const run = path.resolve("runs/l4-lead-20261028");
const d = buildProcessDetail(run, readState(run));
const closed = d.phases.find((phase) => phase.id === "closed");
console.log(JSON.stringify(closed, null, 2));
'
```

Observed：`closed.state === "current"`，`summary.key === "closedPending"`，
`exception.key === "gate"`（后续 `check:trace` FAIL），`final.present === true`。
Expected：`summary.key === "closedDelivered"`；exception 仍可呈现 gate 失败。

页面入口：`node probes/e2e/journey.mjs --only J10`（夹具 `case-rich`）。

## 本该红的检查

`tests/lib/cockpit/cockpit.e2e.mjs` 有阶段/摘要断言，但没有任何 case 断言
“closed + FINAL 存在 ⇒ closedDelivered”；现有 case 要么只测 pending，要么只测
exception，没有把“终态 + 后续 check 失败”组合起来。`cockpit-single-owner` 的
process 契约测试覆盖了 reader 与 verdict，不覆盖摘要归因。

## 修复编组

- 编组: solo
- 共同契约: a phase summary names the phase's durable outcome (delivered or not), independent of a later check exception.
- 同组: —
- 不并组: —

## 修好判据

- 永久回归: `tests/lib/cockpit/cockpit-process.spec.mjs` :: `a closed run with FINAL is summarized as delivered even after a gate exception`
  同时保持 pending 的 closed run 仍 `待关闭与交付`、无 FINAL 的 closed run 仍 pending
  （`a closed run without FINAL stays pending`）、后续 gate 失败仍显示 exception。
- 页面: J10 的 `closed summary is delivered` 仍未采集（需要 dev GUI）；`runtime/e2e/journey/J10-process-narration.png` 与 `report.json` 是修复前的症状观察，不作为修复证据。

## 红绿证据

- 先红: `efef2ab` 的 `node --test --test-name-pattern="a closed run with FINAL is summarized as delivered" tests/lib/cockpit/cockpit-process.spec.mjs`：`actual 'closedPending'` vs `expected 'closedDelivered'`。
- 后绿: 同一文件 3/3（delivered + exception、no-FINAL pending、narrates stages）；`buildProcessDetail` 返回 `closedDelivered` 且 `exception.key='gate'`。
- 变异: `pnpm backlog:prove-red BUG-187-closed-case-summary-pending`: `RED (not ok 1 - a closed run with FINAL is summarized as delivered even after a gate exception)` then `GREEN (tests/lib/cockpit/cockpit-process.spec.mjs :: ...)`。

```diff
diff --git b/packages/bizsim-pack/src/cockpit/process.mjs a/packages/bizsim-pack/src/cockpit/process.mjs
index 1f1e23b..5dd9b5c 100644
--- b/packages/bizsim-pack/src/cockpit/process.mjs
+++ a/packages/bizsim-pack/src/cockpit/process.mjs
@@ -361,6 +361,7 @@ function summaryOf(phase, context) {
             ? { key: 'validatedPending' }
             : { key: 'validatedDone' };
     case 'closed':
+      if (phase.state === 'pending' || phase.state === 'current') return { key: 'closedPending' };
       return present('final') ? { key: 'closedDelivered' } : { key: 'closedPending' };
     default:
       return { key: 'unknown' };
```

## 修复关联

- owner: `packages/bizsim-pack/src/cockpit/process.mjs`（closed summary）
- 永久回归: `tests/lib/cockpit/cockpit-process.spec.mjs`
- 客户端: `packages/bizsim-pack/src/client/surfaces/process.mjs`、`packages/bizsim-pack/src/client/dictionaries-{zh,en}.mjs`
- 相邻消费者: `packages/bizsim-pack/src/cockpit/projection.mjs`（案件卡不显示该摘要）
- 关联 spec: `openspec/specs/cockpit/spec.md` “The process tab narrates phases and folds gate detail”
- 本地证据（修复前症状观察，不是修复证据）: `runtime/e2e/journey/J10-process-narration.png`、`runtime/e2e/journey/report.json`（gitignored）
