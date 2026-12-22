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
review_note: pnpm backlog:prove-red BUG-956-final-key-judgments-multiline-placeholder → RED then GREEN（反向补丁见下；不继承 BUG-919 的历史证据）。
---

# BUG-956: Final gate accepts multi-line placeholder Key judgments when brief gate fails it

## 症状

真实完成的合法 quick_review case，只把 `deliverables/FINAL.md` 的 `## Key judgments` 内容替换为两行中文占位：

```text
待定
待定
```

随后 `runGate(dir,'final')` 返回 `ok:true, errors:[]`，尽管同一 FINAL 的 `runGate(dir,'brief')` 正确返回 `ok:false`，错误 `FINAL section "Key judgments" is only a placeholder`。单行 `待定` 时 final gate 正确报 `FINAL section is empty: Key judgments`；`## Open gaps` 的两行 `待定` 也仍被 final 正确拒绝。正常已填写正文的 baseline 两个 gate 均通过。

违反 [gate 必须对占位块（placeholder block）失败并点名 section 的总合同](../../openspec/specs/run/gates/spec.md#L44-L54)。不是声称整条 advance 可以被绕过：brief gate 对同一文件报错，本卡只证明 `bsim check --gate final` 单独给出 false PASS，审计与消费者会得到矛盾的 gate 裁决，也说明前次 BUG-919 的占位修复仍有未覆盖的 section。

## 根因

`gates/final.ts` 的 `checkFinalSections` 对普通 required prose section 只判 `isPlaceholderText(body)`（已知该 helper 是单行谓词）；对 `Open gaps` 与 `Evidence map` 才分别转专用检查。BUG-919 的修复主要覆盖 Evidence map claim cell 与 Open gaps 的 `isPlaceholderBlock`，没有将多行 block 谓词应用到 Key judgments 等通用 section。`brief` gate 的独立逐行/占位块扫描同样输入却返回红，是现成对照；global TBD/TODO 扫描只能拦那些英文枚举，不能替代中文占位的 block 判定。

边界：单行 `待定` 必须继续失败，真实具体的多行正文必须通过；`Open gaps` 与 Evidence map 已修路径保持；不要把真正以“待定事项：...”写作的正常叙述误杀（使用共享 block 谓词即可）。同一根因在别的基础 FINAL section 的潜在覆盖也应 sweep，但本卡只计一个 section 的真实动态反例。

## 复现

2026-12-22、`0fe378a5`、Node `v24.23.0`。探针用真实 `initRun(quick_review)`、writeFrame/writeBasis/writeScenarios/writeAssessment、真实 ledger 确认、写 brief 与 FINAL，然后仅修改 FINAL 指定 section 文本，调用真实 `runGate(dir,'final')`、`runGate(dir,'brief')`：

```sh
pnpm exec tsx runtime/tmp/round4-hunt/gates2/final-placeholder-probe.ts
```

`runtime/tmp/round4-hunt/gates2/final-placeholder-probe.log` 与 `runtime/tmp/round4-hunt/gates2/lead-final-placeholder.log` 一致：

```text
baseline                          finalOk=true  briefOk=true
Key judgments = 待定\n待定         finalOk=true  briefOk=false ("... is only a placeholder")
Key judgments = 待定               finalOk=false ("FINAL section is empty: Key judgments") briefOk=false
Key judgments = TODO\nTODO        finalOk=false (global TBD/TODO rule)
Open gaps = 待定\n待定              finalOk=false ("FINAL Open gaps is empty...")
```

所有 fixture 临时位于系统 temp；不修改真实 case 或产品文件。注意本卡是 BUG-919 修复未覆盖的 **Key judgments residual**；原卡归档为已修，不重开、不假称同一 Open gaps 症状仍存在。

## 本该红的检查

**缺失检查面：断言／参数化覆盖**。既有 `BUG-919` 回归测了 Evidence map 占位 cells 与 Open gaps 多行占位，没有对普通 `checkFinalSections` 也断言 `isPlaceholderBlock`。升级共享 placeholder helper 后需要验证所有 required prose sections；只测 Open gaps 会把残余形态留绿。回归应要求该两行中文占位 final gate 失败且点名 Key judgments，同时 baseline、具体多行正文与旧 Open gaps 用例通过。

## 修复编组

- 编组: cluster
- 共同契约: 必填语义字段必须验证实际值；占位文本或只有标签没有内容不得当作已填写。
- 同组: BUG-951, BUG-952, BUG-956, BUG-962
- 不并组: 本卡是 `BUG-919` 归档修复的残余覆盖；BUG-953/960/961 是引用解析与文件种类，BUG-957 是 Coverage 路由闭集。

## 修好判据

- 永久回归: `tests/lib/gates/round4-field-semantics.spec.ts` :: `FINAL rejects a multi-line placeholder prose section`
- boundary：具体正文正控、单行占位及 `TODO` 既有拒绝、Open gaps 对照保持；`allowTable: true` 保护表格型正文。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "FINAL rejects a multi-line placeholder prose section" tests/lib/gates/round4-field-semantics.spec.ts`（修复前/反向补丁）→ `Key judgments = 待定\n待定` 被 final gate 接受；见 `runtime/logs/remediation-placeholder-red.log`。
- 后绿: 同一标题命令 → 1 passed / 3 skipped；完整文件 4 passed、test:spec 1699 passed、test:e2e 644 passed。
- 变异: `pnpm backlog:prove-red BUG-956-final-key-judgments-multiline-placeholder` → RED then GREEN（反向补丁见下；不继承 BUG-919 的历史证据）。

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/final.ts a/packages/bizsim-pack/src/lib/gates/final.ts
--- b/packages/bizsim-pack/src/lib/gates/final.ts
+++ a/packages/bizsim-pack/src/lib/gates/final.ts
@@ -229,9 +229,7 @@ function checkFinalSections(text: string, sections: readonly string[], errors: s
     if (section === 'Evidence map' || section === 'Open gaps') continue
     const body = sectionBody(text, section)
     if (body === null) errors.push(`FINAL missing section: ${section}`)
-    else if (!hasSectionContent(text, section) || isPlaceholderText(body) || isPlaceholderBlock(body, { allowTable: true })) {
-      errors.push(`FINAL section is empty: ${section}`)
-    }
+    else if (!hasSectionContent(text, section) || isPlaceholderText(body)) errors.push(`FINAL section is empty: ${section}`)
   }
 }
 
```

## 修复关联

- fix change: `2026-12-22-placeholder-field-semantics`。`packages/bizsim-pack/src/lib/gates/final.ts` 的 `checkFinalSections`（同文件 Open gaps 已用 block predicate）及 `packages/bizsim-pack/src/lib/document.ts` 的 `isPlaceholderText`/`isPlaceholderBlock`；`gates/brief.ts` 的正确拒绝作为同一 FINAL 输入的对照，旧 bilingual/artifact gate suites 保持绿。
