---
status: 已修
opened: 2026-11-23
severity: P2
fix: brief-no-recommendation
review: agent
reviewed: 2026-11-23
reviewer: subagent:3dd539f8-04cb-429c-afe3-1358a57760e1
review_note: backlog:prove-red BUG-220-empty-recommendation-rejected RED then GREEN. Review PASS (subagent 3dd539f8): the predicate accepts absent/null/whitespace-only and still refuses a non-empty non-label; the delta restates the cockpit scenario; the stub does not leak.
---

# BUG-220: An empty ask.recommended is rejected as missing, so the no-recommendation Brief is unreachable

## 症状

一个合法形状的 brief，只把 `ask.recommended` 设为空字符串（spec 明确允许“无推荐”）：

```json
{ "ask": { "question": "...", "options": [ ... ], "recommended": "" } }
```

`buildProjection` 返回：

```text
readiness.state = not_ready
readiness.completeness = missing:ask.recommended
readiness.missing[0].why = "ask.recommended: must name an option label or index"
brief.ask.recommended = ""
```

Brief 因此显示 `简报还没准备好: 还缺 ask.recommended`，而不是 spec 要求的
`未给出推荐`（`ask.noRecommendation`）。`ask.noRecommendation` 这条 copy 在真实页面
永远不可达。

`openspec/specs/cockpit/spec.md` 的 “The decision brief carries the countercase…” →
“Scenario: No recommendation” 写：

> **WHEN** the ask's `recommended` is empty
> **THEN** the Brief says no option is recommended instead of `无`

当前 schema/validator 把空字符串当缺失，直接阻断渲染。

## 根因

触发：`assessment/DECISION.json` 的 `ask.recommended` 是 `""`（或省略）。
机制：`validateBrief` 把 `ask.recommended` 当成必填非空文本；`readiness` 在
`errors.length > 0` 时返回 `not_ready` + `missing: ask.recommended`。但
`AskOptions`（客户端）已经有 `ask.noRecommendation` 分支，spec 也把空推荐列为合法。
schema 与渲染契约不一致：一个允许的展示状态在 readiness 层被拒绝。
owner：`packages/bizsim-pack/src/lib/brief-core.mjs`（`validateBrief` 对
`ask.recommended` 的要求）与 `packages/bizsim-pack/src/lib/brief-readiness.mjs`（missing
归因）。
boundary：合法非空推荐仍必须校验为 option label/index；空推荐应进入 `ready*` 并让
Brief 显示 `未给出推荐`；`ask.options` 仍必须非空；其它字段错误仍 not_ready；不 500。
证伪：若空 `recommended` 的 readiness 为 ready（或 ready_with_gaps）且 Brief 显示
`未给出推荐`，本判断不成立。

## 复现

```sh
cp -R runtime/e2e-operator/project/runs/case-reviewed /tmp/case-norec
node -e '
const fs=require("fs");const p="/tmp/case-norec/assessment/DECISION.json";
const b=JSON.parse(fs.readFileSync(p,"utf8"));b.ask.recommended="";
fs.writeFileSync(p,JSON.stringify(b,null,2));
'
node --input-type=module -e '
import path from "node:path";
import { buildProjection } from "./packages/bizsim-pack/src/cockpit/projection.mjs";
const p = buildProjection(path.resolve("/tmp/case-norec"));
console.log(p.readiness.state, p.readiness.completeness, p.readiness.missing);
'
# Observed: not_ready missing:ask.recommended
```

本轮证据：`runtime/e2e-operator/project/runs/case-norec2`（gitignored）。
复核 2026-11-23：`runtime/verify-wave/f` 复现，`readiness.state=not_ready`、
`completeness=missing:ask.recommended`。

## 本该红的检查

`tests/lib/cockpit/brief-readiness.spec.mjs` 覆盖缺失/字段非法，没有“recommended 为空
但 schema 合法”的 case；`tests/contracts/cockpit-documents.spec.mjs` 没有
`ask.noRecommendation` 的 readiness 可达性断言。检查面停在“空推荐是渲染分支”，没覆盖
“readiness 不允许它到达渲染”。

## 修复编组

- 编组: solo
- 共同契约: an empty recommendation is a legal brief state, not a missing field; readiness and the Brief must agree.
- 同组: —
- 不并组: BUG-186/195 are unreadable/absent brief attribution; this is a valid brief state rejected by schema.

## 修好判据

- 永久回归: `tests/lib/cockpit/brief-readiness.spec.mjs` :: `an empty recommendation is ready, not missing`
  以及 `tests/contracts/cockpit-documents.spec.mjs` :: `the Brief renders noRecommendation for an empty recommended`。
  必须覆盖：空字符串/省略；非空但非 option label 仍拒绝；正常推荐仍渲染；其它字段不变。
- boundary: `ask.options` 非空；`ask.recommended` 非空时仍必须是 label/index；Brief 的
  `AskOptions` 推荐/记录标签不变；readiness 不 500。

## 红绿证据

- 先红: `tests/lib/cockpit/brief-readiness.spec.mjs` 的 `an empty recommendation is ready, not missing`
  失败：空 `recommended` 被 `validateAsk` 判为非法，readiness 返回 `not_ready` +
  `missing:ask.recommended`。（`cockpit-documents` 的渲染用例在修前即为绿：组件本来就会显示
  “未给出推荐”，这正是“copy 存在却不可达”的证据。）
- 后绿: 该用例 PASS；`brief-readiness.spec`、`cockpit-documents.spec`、`brief.e2e`、`cli/brief.e2e`
  共 51 例全绿；真实入口 `runtime/verify-wave/norec` 的 projection 变为
  `ready_with_gaps` / `complete` / `missing: []`。
- 变异: `pnpm backlog:prove-red BUG-220-empty-recommendation-rejected` 在下面的反向补丁上 RED
  （`not ok 1 - an empty recommendation is ready, not missing`），HEAD 上 GREEN。
- 反向补丁（恢复“非空才合法”的旧守卫）：

```diff
--- a/packages/bizsim-pack/src/lib/brief-core.mjs
+++ b/packages/bizsim-pack/src/lib/brief-core.mjs
@@ -235,15 +235,9 @@
     const where = `ask.options[${index}]`;
     for (const key of ['label', 'consequence', 'protocol_option']) if (!text(option?.[key])) fail(`${where}.${key}`, 'is required');
   }
-  // An empty recommendation is a state the Brief renders (ask.noRecommendation),
-  // not a missing field: absent, null, and whitespace-only are one state.
-  const recommended = ask.recommended;
-  const noRecommendation = recommended === undefined
-    || recommended === null
-    || (typeof recommended === 'string' && recommended.trim() === '');
-  if (!noRecommendation) {
+  if (ask.recommended !== undefined && ask.recommended !== null) {
     const labels = options.map((option) => text(option?.label));
-    if (!labels.includes(text(recommended)) && !Number.isInteger(recommended)) {
+    if (!labels.includes(text(ask.recommended)) && !Number.isInteger(ask.recommended)) {
       fail('ask.recommended', 'must name an option label or index');
     }
   }
```

## 修复关联

- owner: `packages/bizsim-pack/src/lib/brief-core.mjs`（`validateBrief`）
- readiness: `packages/bizsim-pack/src/lib/brief-readiness.mjs`
- 客户端: `packages/bizsim-pack/src/client/surfaces/brief.mjs`（`AskOptions`）、`dictionaries-{zh,en}.mjs`（`ask.noRecommendation`）
- 关联 spec: `openspec/specs/cockpit/spec.md` “Scenario: No recommendation”
- 本地证据: `runtime/e2e-operator/project/runs/case-norec2`（gitignored）
