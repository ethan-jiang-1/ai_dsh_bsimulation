---
status: 已修
opened: 2026-12-20
severity: P0
source: contract
fix: 2026-12-20-host-role-isolation-boundary
family: host-role-isolation-boundary
review: agent
reviewed: 2026-12-20
reviewer: subagent:hostguard-reviewer
review_note: backlog:prove-red BUG-813-panelist-owned-verdicts-hijack RED then GREEN; independent review subagent:hostguard-reviewer APPROVED
---

# BUG-813: Panelist 盲审隔离被执行前写入的 `ownedVerdicts` 劫持

## 症状

专家组盲审互不可读、不可跨专家覆写 verdict。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

守卫在工具实际执行前就把目标路径登记进 `ownedVerdicts`（即使后续 `edit` 失败），导致第二名 Panelist 可借失败 `edit` 抢注所有权后读取并覆写他人 verdict。

定位：[role-guard.ts](../../packages/bizsim-pack/src/hitl/role-guard.ts#L580)（`ownedVerdicts`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C2` — 多 Agent / 只读隔离与守卫顺序。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-04 [P0] w1=undefined e2=undefined r2=undefined w2=undefined ownedSize=2`。
```

## 本该红的检查

- 现有 `role-guard` / `checkpointAskDecision` / retry-breaker 套件没有覆盖这个路径（`ownedVerdicts` 执行前登记、只读会话委托、选项文案或守卫注册顺序）；缺负控红测。
- 修就绪时须先在建议泳道（`tests/hitl/egress.spec.ts / tests/lib/host`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: Role boundaries follow the authenticated host session identity: a panelist may only write its own new verdict and a read-only viewer may only invoke read tools.
- 同组: BUG-813-panelist-owned-verdicts-hijack, BUG-817-view-session-delegates-writable-subagent
- 不并组: BUG-810..818 的 shell parser 家族；BUG-819 的 H2 选项家族；BUG-820 的 retry breaker 家族。
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/hitl/round1-host-guard-boundary.spec.ts` :: a failed panelist edit cannot claim another panelist verdict
- 必须保持绿色：既有 `tests/hitl/write-fence-matrix.spec.ts`、`tests/hitl/egress.spec.ts`、`tests/hitl/bash-differential.e2e.ts`、`tests/lib/host/host-role-guards.spec.ts` 的合法读写与角色边界样本，以及普通 `work/` 写入。

## 红绿证据

- 先红: 修复前第二个 Panelist 对既有 panel/verdicts/cfo.json 的失败 edit 返回 undefined，随后 read 与 write 也被放行；首轮 `tests/hitl/round1-host-guard-boundary.spec.ts` 11/11 红。
- 后绿: 修复后该命名回归通过；`tests/hitl` 与 `tests/lib/host` 全量 21 files / 214 tests 通过。
- 变异: `pnpm backlog:prove-red BUG-813-panelist-owned-verdicts-hijack` RED then GREEN（下方 reverse patch 只回退本卡修复）。

````diff
diff --git a/packages/bizsim-pack/src/hitl/role-guard.ts b/packages/bizsim-pack/src/hitl/role-guard.ts
index 3deeabc7..a49dc04b 100644
--- a/packages/bizsim-pack/src/hitl/role-guard.ts
+++ b/packages/bizsim-pack/src/hitl/role-guard.ts
@@ -1,7 +1,7 @@
 import path from 'node:path'
 import { hasDecisionTypeAt } from '../lib/ledger.ts'
 import { canonicalPath } from '../lib/paths.ts'
-import { caseFiles, readJsonObject } from '../lib/read.ts'
+import { readJsonObject } from '../lib/read.ts'
 import { expandHome } from '../lib/setup-record.ts'
 import { shellWriteTargets } from '../lib/shell.ts'
 import { errorCodeOf, isRecord } from '../lib/value.ts'
@@ -285,15 +282,6 @@ function evaluatePanelistWrite(
         'role write denied: panelist session already owns a different verdict file',
       )
     }
-    if (!existingOwned) {
-      const ownedByAnother = [...ownedVerdicts.entries()].some(([key, value]) => key !== ownerKey && value === hit.canonTarget)
-      if (ownedByAnother || caseFiles(hit.canonCase).exists(hit.rel)) {
-        return makeDeny(
-          BIZSIM_ERROR_CODES.ROLE_WRITE_SCOPE,
-          'role write denied: panelist may not claim a verdict file it does not own',
-        )
-      }
-    }
     uniqueTargets.add(hit.canonTarget)
   }
   if (uniqueTargets.size > 1) {
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[role-guard.ts](../../packages/bizsim-pack/src/hitl/role-guard.ts#L580)（`ownedVerdicts`）
- 永久回归落点：`tests/hitl/round1-host-guard-boundary.spec.ts` :: a failed panelist edit cannot claim another panelist verdict
