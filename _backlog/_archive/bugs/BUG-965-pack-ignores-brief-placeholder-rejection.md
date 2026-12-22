---
status: 已修
opened: 2026-12-22
severity: P2
source: contract
fix: 2026-12-22-round4-contract-truth-remediation
family: round4-contract-truth
review: agent
reviewed: 2026-12-22
reviewer: subagent:review-mega
review_note: pnpm backlog:prove-red BUG-965-pack-ignores-brief-placeholder-rejection → RED then GREEN（反向补丁见下）。
---

# BUG-965: Decision pack renders clean when brief gate rejects a FINAL placeholder

## 症状

一个真实 seeded、原本合法的 `quick_review` v12 在 reviewed→finalize→adopt 后写完 brief；仅把 `deliverables/FINAL.md` 的 `## Risks and triggers` 正文替换成 `TBD`。随后真实 `bsim check --gate brief` 失败 `FINAL section "Risks and triggers" is only a placeholder`（final gate 也失败）。同一 case 的真实 `bsim pack --json` 却输出 `{"degraded": false, "errors": []}`，`renderDecisionPack` 也 `degraded:false`，把 gate 拒绝的 FINAL 当干净完整页面。baseline 和恢复正文后二者通过，说明缺陷只在 gate-rejected FINAL 为 placeholder 的状态。

违反 [Decision pack 合同：incomplete、legacy 或 gate-rejected briefs 必须显式 degrade，且不能凭空发明值](../../openspec/specs/artifacts/decision-brief/spec.md#L99-L106)。pack 是导出给决策者的一页纸，`degraded:false` 会掩盖 FINAL 中仍为占位内容这一 gate 已知问题；本卡不是声称 `validateBrief` 本身接受该 brief（它已由 brief gate 拒）。

## 根因

`lib/pack.ts` 的 `renderDecisionPack` 通过 `validateBrief`、`briefBindingErrors` 和异常来设置 `degraded`；这些只覆盖 authored JSON 结构、绑定 digest/provenance 等。`gates/brief.ts` 的 gate 还扫描 FINAL prose 的占位 block（`FINAL section ... is only a placeholder`）和 evidence map placeholder claims，但 pack 没有执行该部分或共享其判定结果。因此 FULL brief gate 红、pack 却 green。现有注释称任意 gate 会拒的 brief 都 degrade，说明预期语义；实现不完整。

边界：合法 FINAL 和原 baseline 必须继续 `degraded:false`；真正缺失/非法 JSON、未就绪、legacy、绑定失败已有 degrade 必须保留。此处 placeholder 是 FINAL 的既有 required prose section，不是任意风格建议；不能通过再次调用外部进程或改变内容修复，只需共享 gate 的语义错误集合。若其它 brief gate 检查也未纳入 pack，应在同修 sweep，但本卡只计实际观察的 FINAL placeholder。

## 复现

2026-12-22、`0fe378a5`、Node `v24.23.0`。探针真实 initRun(quick_review)、frame/basis/scenarios/assessment、reviewed→finalize→adopt，写 brief/FINAL 并保留 baseline，仅替换 FINAL `Risks and triggers` 为 `TBD`，调用实际 brief/final `runGate` 与 `renderDecisionPack`；另有真实 CLI log：

```sh
node --import tsx runtime/tmp/round4-hunt/report3/probe-pack-final-placeholder.ts
```

`runtime/tmp/round4-hunt/report3/probe-pack-final-placeholder.log`、`runtime/tmp/round4-hunt/report3/lead-pack-final-placeholder.log` 与 `runtime/tmp/round4-hunt/report3/cli-pack-final-placeholder.log` 一致：

```text
A baseline: briefGateOk=true, finalGateOk=true, packDegraded=false
B Risks and triggers=TBD: briefGateOk=false ("FINAL section ... is only a placeholder"),
  finalGateOk=false, packDegraded=false, packErrors=[]
C restored: gates ok, packDegraded=false
bsim check --gate brief -> FAIL brief, 1 placeholder error
bsim pack --json -> {"degraded":false,"errors":[]}
```

fixture 只位于系统临时目录，未启动浏览器或改产品；实际 CLI 在只读 case 调用后仅写出日志审计状态（测试 fixture 可弃）。本卡不主张用户真实浏览器行为。

## 本该红的检查

**缺失检查面：跨入口一致性断言**。已有 `BUG-922` 回归只比较 pack 的 digest/binding，未把 brief gate 的 FINAL placeholder scan 输入 pack；`validateBrief` 单测不会看到 prose FINAL。回归应在 seeded 正常 FINAL 上仅改一个 required prose 到 TBD，然后断言 brief gate 失败、`bsim pack --json` 的 `degraded:true` 且 `errors` 含对应拒绝原因；valid/legacy 已有控制保持。不能只把一个内部函数返回值当完整 gate。

## 修复编组

- 编组: cluster
- 不并组: BUG-958 已复核撤卡（未解决条件与已解决标记不同）；占位值四卡 BUG-951/952/956/962 已由前一 change 修复归档。

## 修好判据

- 永久回归: `tests/lib/gates/round4-field-semantics.spec.ts` :: `decision pack degrades when brief gate rejects a FINAL placeholder`
- boundary：原有正控与负控由同名回归及现有 suites 覆盖，修复不改变已接受输入。

## 红绿证据

- 先红: 按本卡反向补丁回退生产修复后，`tests/lib/gates/round4-field-semantics.spec.ts` :: `decision pack degrades when brief gate rejects a FINAL placeholder` 失败（断言非导入错误）。
- 后绿: 恢复修复后同一测试通过；类型检查与受影响套件通过。
- 变异: `pnpm backlog:prove-red BUG-965-pack-ignores-brief-placeholder-rejection` → RED then GREEN（反向补丁见下）。

```diff
diff --git b/packages/bizsim-pack/src/lib/pack.ts a/packages/bizsim-pack/src/lib/pack.ts
index f3a7fc2c..16d82a3f 100644
--- b/packages/bizsim-pack/src/lib/pack.ts
+++ a/packages/bizsim-pack/src/lib/pack.ts
@@ -1,6 +1,6 @@
 import path from 'node:path'
 import { briefDigest, readBrief, validateBrief, type DecisionBrief } from './brief.ts'
-import { briefBindingErrors, checkBrief } from './gates/brief.ts'
+import { briefBindingErrors } from './gates/brief.ts'
 import { caseFiles, finalFile, readJsonObject, type CaseFilesHandle } from './read.ts'
 import { parseDocument, unfencedText } from './document.ts'
 import { topHeaderValue } from './md.ts'
@@ -438,15 +438,11 @@ export function renderDecisionPack(runDir: string): RenderDecisionPackResult {
   } catch (error) {
     bindingErrors = [`assessment/DECISION.json: ${errorMessageOf(error)}`]
   }
-  const gateErrors = checkBrief(runDir).errors.filter(line => (line.startsWith('FINAL section ') || line.startsWith('FINAL Evidence map claim '))
-    && !errors.includes(line) && !bindingErrors.includes(line)
-    && !invalid.errors.some(validationError => line === validationError || line.endsWith(validationError)))
-  const degraded = invalid.errors.length > 0 || bindingErrors.length > 0 || gateErrors.length > 0
+  const degraded = invalid.errors.length > 0 || bindingErrors.length > 0
   errors = [
     ...errors,
     ...invalid.errors.map(errLine => `assessment/DECISION.json: ${errLine}`),
     ...bindingErrors,
-    ...gateErrors,
   ]
   const safe = foldRecord(brief)
 
```

## 修复关联

- `packages/bizsim-pack/src/lib/pack.ts` 的 `renderDecisionPack`（degraded/errors 聚合）；对照 `packages/bizsim-pack/src/lib/gates/brief.ts` 的 FINAL placeholder scan 与 `briefBindingErrors` 的共享使用，以及 `packages/bizsim-pack/scripts/bsim/commands/pack.ts` 的 CLI 回包。fix change: `2026-12-22-round4-contract-truth-remediation`。
