---
status: 已修
opened: 2026-12-22
severity: P2
source: contract
fix: 2026-12-22-placeholder-field-semantics
family: placeholder-field-semantics
review: agent
reviewed: 2026-12-22
reviewer: subagent:review-placeholders
review_note: pnpm backlog:prove-red BUG-952-frame-question-placeholder-passes → RED then GREEN（反向补丁见下）。
---

# BUG-952: Confirmed H0 frame accepts placeholder decision questions

## 症状

用 `bsim init` 的真实初始化入口提交单行问题 `TBD`，完成 frame/H0 confirm 后，真实 `runGate(dir,'frame')` 返回 `ok:true, errors:[]`，`structure` gate 也通过；`RUN.md` 的 Decision question 读回原样 `TBD`。`待定`、`TODO`、`placeholder` 同样通过。正常具体问题 `Should we launch the pilot in Q3?` 是对照通过；`TBD in H0.` 与 `<what decision>` 两个已识别的 pending 形态仍被 frame gate 正确拒绝。

违反 [H0 合同：advance 到 framed 必须已有最新 confirm、非占位问题及完整 frame](../../openspec/specs/run/protocol/spec.md#L70)。这里 H0 确认已经真实写入 ledger，但被确认的问题只是占位文字，不能提供可回答的决策对象；本卡没有声称已经实际成功执行 `bsim advance`，证明的是它必经的 frame gate 对明确占位词放行。

## 根因

`initRun` 接收的单行问题被写入 `RUN.md ## Decision question`；确认后的 `readQuestion` 只把缺失/空文本、`TBD in H0.` 和尖括号占位形态映射为 `(H0 pending)`。frame gate 随后仅比较读回值是否等于该字面 marker，未调用已有的共享 `isPlaceholderText`（frame 的其它 prose 字段与其它表字段使用它）。因此已确认的 `TBD`、`TODO`、`待定`、`placeholder` 不是 marker，frame 直接通过。其它 frame 必需分区完整，排除了整个 gate 被跳过。

边界：`TBD in H0.` 的真正未确认/待定 marker 必须继续拒绝；正常单行决策问题必须继续逐字通过；结构破坏问题在 init 阶段拒绝是另一层，不把两者混淆。修法需在问题语义边界复用统一占位谓词或统一 pending 表达，不把包含 `TBD` 的正常决策句子一概拒绝。

## 复现

2026-12-22、`0fe378a5`、Node `v24.23.0`。探针逐个用真实 `initRun({question, runType:'quick_review'})` 建隔离 case，填写完整合法 frame，用实际 ledger `appendDecision` 写 `frame_run / confirm / owner: human`，然后对同一 case 调真实 `runGate(dir,'frame')` 与 `runGate(dir,'structure')`：

```sh
pnpm exec tsx runtime/tmp/round4-hunt/gates2/frame-question-probe.ts
```

`runtime/tmp/round4-hunt/gates2/frame-question-probe.ts` 的 `runtime/tmp/round4-hunt/gates2/frame-question-probe.log` 与 `runtime/tmp/round4-hunt/gates2/lead-frame-recheck.log` 结果一致：

```text
positive "Should we launch the pilot in Q3?"  frameOk:true,  errors:[]
tbd      "TBD"                                frameOk:true,  errors:[]; question readback "TBD"
zh       "待定"                               frameOk:true,  errors:[]; question readback "待定"
todo     "TODO"                               frameOk:true,  errors:[]; question readback "TODO"
placeholder "placeholder"                      frameOk:true,  errors:[]
tbd_in_h0 "TBD in H0."                        frameOk:false, "RUN.md decision question is missing or pending H0 confirmation"
angle    "<what decision>"                    frameOk:false, same diagnostic
```

探针的 `writeFrame` 是仓库测试 helper，会填好 frame 其它段；对 `TBD in H0.` 对照特地在 helper 后恢复该问题文本以测试现有 pending 路径。所有隔离 case 在系统临时目录，未改 product 文件；本卡不主张真实用户点击或 3080 页面操作。

## 本该红的检查

**缺失检查面：断言**。现有 frame 测试覆盖缺 confirm、合法问题逐字读回与显式 pending marker，未把共享占位谓词识别出的普通占位词通过真实 init 路径送入确认后 frame。只断言 equals `(H0 pending)` 会漏掉同义占位文本。回归应在真实 init→confirm→frame gate 测试 `TBD`、`TODO`、`待定`，断言拒绝且不进入 framed，同时保留具体问题和真正 pending marker 的对照。

## 修复编组

- 编组: cluster
- 共同契约: 必填语义字段必须验证实际值；占位文本或只有标签没有内容不得当作已填写。
- 同组: BUG-951, BUG-952, BUG-956, BUG-962
- 不并组: BUG-953/960/961 是引用解析与文件种类；BUG-957 是 Coverage 路由闭集；BUG-949 是现金流单位，均不是占位值谓词。

## 修好判据

- 永久回归: `tests/lib/gates/round4-field-semantics.spec.ts` :: `confirmed frame rejects placeholder decision questions`
- boundary：具体问题正控通过，`TBD in H0.`/尖括号显式 pending 路径保持；ledger confirm 是真实写入。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "confirmed frame rejects placeholder decision questions" tests/lib/gates/round4-field-semantics.spec.ts`（修复前/反向补丁）→ `TBD` 等被 frame gate 接受而断言失败；见 `runtime/logs/remediation-placeholder-red.log`。
- 后绿: 同一标题命令 → 1 passed / 3 skipped；完整文件 4 passed、test:spec 1699 passed、test:e2e 644 passed。
- 变异: `pnpm backlog:prove-red BUG-952-frame-question-placeholder-passes` → RED then GREEN（反向补丁见下）。

```diff
diff --git b/packages/bizsim-pack/src/lib/run-question.ts a/packages/bizsim-pack/src/lib/run-question.ts
--- b/packages/bizsim-pack/src/lib/run-question.ts
+++ a/packages/bizsim-pack/src/lib/run-question.ts
@@ -3,7 +3,6 @@ import { sectionBody } from './md.ts'
 import { caseFiles } from './read.ts'
 import { latestDecision } from './ledger.ts'
 import { errorCodeOf } from './value.ts'
-import { isPlaceholderText } from './document.ts'
 
 /**
  * The exact H0 question from RUN.md, or the pending marker.
@@ -28,7 +27,7 @@ export function readQuestion(
   const body = sectionBody(files.read(file), 'Decision question')
   if (!body) return '(H0 pending)'
   const text = body.replace(/\s+/g, ' ').trim()
-  if (!text || /^(?:TBD in H0\.?|<.*>)$/i.test(text) || isPlaceholderText(text)) return '(H0 pending)'
+  if (!text || /^(?:TBD in H0\.?|<.*>)$/i.test(text)) return '(H0 pending)'
   return text
 }
 
```

## 修复关联

- fix change: `2026-12-22-placeholder-field-semantics`。`packages/bizsim-pack/src/lib/run-question.ts` 的 `readQuestion`、`packages/bizsim-pack/src/lib/gates/frame.ts` 的 question predicate；共享 `packages/bizsim-pack/src/lib/document.ts` 的 `isPlaceholderText` 是单一词汇。`init` 写入及 `advance --to framed` 的同族 pending 检查使用同一读回路径，已 sweep。
