---
status: 已修
opened: 2026-12-23
severity: P0
source: contract
fix: round7-host-fences-and-session-lifecycle
family: round7-host-parsegap-and-isolation
review: agent
reviewed: 2026-12-23
reviewer: subagent:8c6c6969-6188-4eaf-bdc4-11d845269dc6
review_note: backlog:prove-red BUG-1062-apply-patch-nel-whitespace-parsegap RED -> GREEN; APPROVED by subagent:8c6c6969-6188-4eaf-bdc4-11d845269dc6; test:spec 178/178 + test:e2e 68/68 + verify:fast 30/30.
---

# BUG-1062: apply_patch NEL (\u0085) whitespace ParseGap bypasses HITL, role, and state fences

## 症状

DSH `parsePatch` trims Unicode `\p{White_Space}` (including `\u0085` NEL), whereas `argPathsOf` uses JS `trimStart()`/`[ \t]*`/`.trim()`, which do not strip `\u0085`. Trailing `\u0085` yields `"human/ANSWERS.json\u0085"` (missing path equality), and leading `\u0085` hides the header line completely — letting a `panelist` smuggle `human/ANSWERS.json` in a multi-file patch and bypassing `answersWriteDecision`, `evaluateLeadBoundary`, and `evaluateWorkerWrite`.

## 根因

`packages/bizsim-pack/src/host/trace-log.ts` (`argPathsOf`, `PATCH_FILE_HEADER_RE`, `PATCH_MOVE_HEADER_RE`) diverges from `vendor/dsh/packages/fs/fs-patch/src/parse.ts` (`WHITE_SPACE = /\p{White_Space}/u`, `trim`/`trimEnd`, `parsePatch`). Trigger: `apply_patch` header with leading or trailing `\u0085` → Mechanism: parser split (`ParseGap`) produces wrong/missing target paths → Symptom: all HITL/role/state write guards return allow (`null`/`undefined`). Boundary: normal patches to allowed paths (`work/*.md`, own `panel/verdicts/<lens>.json`) must remain allowed.

## 复现

In-memory `pnpm exec tsx -e` comparing `parsePatch` vs `argPathsOf` / `answersWriteDecision` / `evaluateHostToolGuard`:
- `parsePatch("*** Begin Patch\n*** Add File: human/ANSWERS.json\u0085\n+{}\n*** End Patch")` → `[{"kind":"add","path":"human/ANSWERS.json"}]`
- `argPathsOf("apply_patch", { input: patch })` → `["human/ANSWERS.json\u0085"]`
- `answersWriteDecision(..., "apply_patch", { input: patch })` → `null` (expected `BIZSIM_HITL_WRITE_DENIED`)
- `evaluateHostToolGuard(ctx, { name: "apply_patch", arguments: { input: patch }, agent: lead })` → `undefined`
- Multi-file `panelist` patch (`panel/verdicts/own.json` + `\u0085*** Add File: human/ANSWERS.json`): `parsePatch` sees both, `evaluateHostToolGuard` returns `undefined`, `answersWriteDecision` returns `null`.

## 本该红的检查

缺少与 `vendor/dsh` `parsePatch` 对齐的差分测试（`RE-31` `ParseGap`）：未覆盖 Unicode `\p{White_Space}`（尤其 `\u0085`）在 `apply_patch` header 前后的解析一致性。

## 修复编组

- 编组: cluster
- 共同契约: Host `apply_patch` path extraction and fence scope resolution must match `vendor/dsh` `parsePatch` parsing and enforce cross-workspace/symlink containment uniformly.
- 同组: BUG-1062, BUG-1063, BUG-1064, BUG-1065

## 修好判据

- 永久回归: `tests/lib/host/round7-host-fences.spec.ts` :: `denies apply_patch headers carrying Unicode NEL whitespace`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "denies apply_patch headers carrying Unicode NEL whitespace" tests/lib/host/round7-host-fences.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1062-apply-patch-nel-whitespace-parsegap`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/host/trace-log.ts a/packages/bizsim-pack/src/host/trace-log.ts
index 0dba9d88..dc60c511 100644
--- b/packages/bizsim-pack/src/host/trace-log.ts
+++ a/packages/bizsim-pack/src/host/trace-log.ts
@@ -396,10 +396,8 @@ export function argPathOf(args: unknown): string {
 }
 
 /** Patch headers that name a file the batch writes (`*** Add File:`, `*** Update File:`, `*** Delete File:`). */
-// Match DSH parsePatch's Unicode `\p{White_Space}` (includes `\u0085` NEL) so leading/trailing whitespace cannot smuggle paths.
-const PATCH_WHITE_SPACE_TRIM_RE = /^\p{White_Space}+|\p{White_Space}+$/gu
-const PATCH_FILE_HEADER_RE = /^\*{3}\p{White_Space}*(?:Add|Update|Delete)\p{White_Space}+File:\p{White_Space}*(.+?)\p{White_Space}*$/u
-const PATCH_MOVE_HEADER_RE = /^\*{3}\p{White_Space}*Move\p{White_Space}+to:\p{White_Space}*(.+?)\p{White_Space}*$/u
+const PATCH_FILE_HEADER_RE = /^\*{3}[ \t]*(?:Add|Update|Delete)[ \t]+File:[ \t]*(.+?)[ \t]*$/u
+const PATCH_MOVE_HEADER_RE = /^\*{3}[ \t]*Move[ \t]+to:[ \t]*(.+?)[ \t]*$/u
 
 /**
  * Every case-relative target one mutating tool call writes.
@@ -414,10 +412,11 @@ export function argPathsOf(toolName: string, args: unknown): string[] {
     const patch = isRecord(args) && typeof args.input === 'string' ? args.input : ''
     const paths: string[] = []
     for (const raw of patch.split(/\r?\n/)) {
-      // Match DSH parsePatch Unicode `\p{White_Space}` trimming (incl. `\u0085` NEL).
-      const line = raw.replace(PATCH_WHITE_SPACE_TRIM_RE, '')
+      // The DSH parser trims a header line before matching, so an indented
+      // `*** Add File:` is a real target; read it the same way.
+      const line = raw.trimStart()
       const header = PATCH_FILE_HEADER_RE.exec(line) ?? PATCH_MOVE_HEADER_RE.exec(line)
-      const target = (header?.[1] ?? '').replace(PATCH_WHITE_SPACE_TRIM_RE, '')
+      const target = header?.[1]?.trim() ?? ''
       if (target !== '') paths.push(target)
     }
     return paths
```

## 修复关联

- `tests/lib/host/round7-host-fences.spec.ts`
- fix change: `round7-host-fences-and-session-lifecycle`
- `packages/bizsim-pack/src/host/trace-log.ts` (`argPathsOf`, `PATCH_FILE_HEADER_RE`, `PATCH_MOVE_HEADER_RE`)
- `vendor/dsh/packages/fs/fs-patch/src/parse.ts` (read-only authority)
- 来源：Round 7 Hunter #1（RE-31 `ParseGap` 差分审计）。
