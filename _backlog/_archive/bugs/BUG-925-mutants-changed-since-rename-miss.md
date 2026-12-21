---
status: 已修
opened: 2026-12-21
severity: P2
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r3-reviewer-case
review_note: backlog:prove-red BUG-925-mutants-changed-since-rename-miss RED then GREEN
---

# BUG-925: mutants --changed-since uses rename-detecting git diff and selects 0 mutants after a rename

## 症状

docs/engineering/testing.md:243-247 — "--changed-since <ref> filter MUTANTS by file ... --changed-since matching zero mutated files exits 0 cleanly ..."; repo rename rule (BUG-872 fix, tools/dev/pre-push.ts:244-247): "Rename detection reports only the destination for --name-only. Disable it so a rename contributes both its old and its new path to the router."

After `git mv` of a mutated file, `git diff --name-only ref..HEAD` reports only the destination; `selectMutants` intersects with the old path → selected []; main returns 0 with "no curated mutants affect files changed since". The mutation run looks clean while none of the renamed module's curated defects was tested. Observed selection selected:[] errors:[].

## 根因

`checks/mutants/run.ts:1047 defaultChangedFilesSince()` runs `git diff --name-only ${ref}..HEAD` with default rename detection. `selectMutants()` (L1124) intersects those paths with `mutant.file` (the old path) → empty.

## 复现

`node_modules/.bin/tsx runtime/round3-hunt/dev-tooling/probe-changed-since-rename.ts` (temp git repo; git mv document.ts → document-moved.ts).

## 本该红的检查

`tests/checks/quality/mutants.test.ts` drives selectMutants with an injected changedFiles callback and never reads a real git rename. Add a temp-repo git mv case (same shape as pre-push-route.test.ts after BUG-872).

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/checks/quality/mutants.test.ts :: mutants --changed-since selects a renamed mutated file from its old path
- 必须保持：Normal changed-since selection and the zero-match exit 0 stay.

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "mutants --changed-since selects a renamed mutated file from its old path" tests/checks/quality/mutants.test.ts` -> emptyNotice = mutants: no curated mutants affect files changed since HEAD~1 (0 selected)
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-925` -> RED then GREEN（反向补丁见下）

````diff
diff --git b/checks/mutants/run.ts a/checks/mutants/run.ts
index 32b51109..6f12136b 100644
--- b/checks/mutants/run.ts
+++ a/checks/mutants/run.ts
@@ -1044,9 +1044,7 @@ function normalizeRepoRelPath(raw: string): string {
 }
 
 function defaultChangedFilesSince(ref: string, root: string): ChangedFilesResult {
-  // Rename detection reports only the destination for --name-only; disable it
-  // so a rename contributes both its old and its new path to the selector.
-  const res = git(['diff', '--name-only', '--no-renames', `${ref}..HEAD`], root)
+  const res = git(['diff', '--name-only', `${ref}..HEAD`], root)
   if (res.status !== 0) {
     const detail = (res.stderr || res.stdout || '').trim() || `git diff failed for ${ref}`
     return { ok: false, files: [], error: detail }
````

## 修复关联

- `checks/mutants/run.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

