---
status: 调查中
opened: 2026-12-23
severity: P0
source: contract
fix: none
family: round7-host-parsegap-and-isolation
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

- 永久回归: tests/hitl/apply-patch-parsegap.spec.ts（待修时落测） :: `denies apply_patch headers carrying Unicode NEL whitespace`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/host/trace-log.ts` (`argPathsOf`, `PATCH_FILE_HEADER_RE`, `PATCH_MOVE_HEADER_RE`)
- `vendor/dsh/packages/fs/fs-patch/src/parse.ts` (read-only authority)
- 来源：Round 7 Hunter #1（RE-31 `ParseGap` 差分审计）。
