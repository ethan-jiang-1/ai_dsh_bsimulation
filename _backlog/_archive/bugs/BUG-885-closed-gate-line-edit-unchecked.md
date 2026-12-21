---
status: 已修
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r2-reviewer
review_note: independent review subagent:r2-reviewer APPROVED; backlog:prove-red BUG-885-closed-gate-line-edit-unchecked RED then GREEN
---

# BUG-885: at phase closed an edited - Gate: line passes checkStructure (only a missing line is caught)

## 症状

reviewed quick_review seed → `setState {phase:'closed',status:'closed_unpublished'}` → `writeCurrent`（写 `- Gate: none (decision step; see \`reference/PHASES.md\`)`）→ 把该行改成 `- Gate: closed: \`none\`` 后 `checkStructure(runDir)` 的 gate-line 错误为空（前后都只有 `missing deliverables/FINAL.md`）。删除该行会被抓，篡改不会被抓；`accepted_working_view` 同理。违反 gates spec「Its - Gate: line SHALL equal the exact gate set … (or the documented decision-step text), so a weakened or edited line fails structure」。

## 根因

gates/structure.ts 的 `expectedGateLine()` 在 closed 返回 null（没有 next target）；`compassFieldErrors` 只在 `expectedGate !== null` 时比较（缺失分支仍会报）。`deriveCompass` 实际仍写 `- Gate: none (decision step; …)`。即 closed 阶段的 Gate 行只有「存在性」检查，没有「等于派生值」检查。

## 复现

`pnpm exec tsx runtime/round2-hunt/owner-pair-roundtrip/poc-closed-gate-line.ts`

## 本该红的检查

BUG-847 的回归只覆盖 reviewed；没有 closed（closed_unpublished / accepted_working_view）的 Gate-line 篡改用例。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/gates/round2-gate-totality.spec.ts :: `an edited Gate line at closed fails structure`
- 必须保持：closed 正常 Gate 行与缺失行报错。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "an edited Gate line at closed fails structure" tests/lib/gates/round2-gate-totality.spec.ts` -> checkStructure accepted an edited Gate line at closed
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-885-closed-gate-line-edit-unchecked` -> RED then GREEN（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/structure.ts a/packages/bizsim-pack/src/lib/gates/structure.ts
index ac1af1b7..ddf74c48 100644
--- b/packages/bizsim-pack/src/lib/gates/structure.ts
+++ a/packages/bizsim-pack/src/lib/gates/structure.ts
@@ -13,7 +13,6 @@ import { readQuestionSafe } from '../run-question.ts'
 import { errorMessageOf } from '../value.ts'
 import type { GateCheckResult } from './read-state.ts'
 import { checkRecord } from './record.ts'
-import { gateData } from './gate-data.ts'
 
 const LEGACY_REQUIRED = [
   'state.json',
@@ -113,9 +112,6 @@ function reviewedGateText(state: RunState, runDir: string): string {
 function expectedGateLine(state: RunState, runDir: string): string | null {
   if (state.status === 'blocked' || state.status === 'superseded') return 'none (decision step; see `reference/PHASES.md`)'
   if (state.phase === 'reviewed') return reviewedGateText(state, runDir)
-  // The closed phase has no advance target, but deriveCompass still writes the
-  // decision-step line; a missing check let an edited Gate line pass (BUG-885).
-  if (state.phase === 'closed') return 'none (decision step; see `reference/PHASES.md`)'
   let target: string | null = null
   if (state.phase === 'intake') target = 'framed'
   else if (state.phase === 'framed') target = 'basis'
@@ -284,7 +280,7 @@ function v8Required(state: RunState | null, runDir: string, errors: string[]): s
 }
 
 /** Validate run-bundle structural completeness, CURRENT.md parity, and basis freeze. */
-function checkStructureInner(runDir: string): GateCheckResult {
+export function checkStructure(runDir: string): GateCheckResult {
   const files = caseFiles(runDir)
   const errors: string[] = []
   let state: RunState | null = null
@@ -345,7 +341,3 @@ function checkStructureInner(runDir: string): GateCheckResult {
   }
   return { ok: errors.length === 0, errors }
 }
-
-export function checkStructure(runDir: string): GateCheckResult {
-  return gateData(() => checkStructureInner(runDir))
-}
```

## 修复关联

- `packages/bizsim-pack/src/lib/gates/structure.ts`（`expectedGateLine` / `compassFieldErrors`）
- `packages/bizsim-pack/src/lib/navigation.ts`（`deriveCompass`）
- 契约：`openspec/specs/run/gates/spec.md`
