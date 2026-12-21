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
review_note: backlog:prove-red BUG-901-credentials-refs-four-space-indent RED then GREEN
---

# BUG-901: The credential refs scanner only understands two-space indentation; a valid four-space .credentials.yaml is never inherited

## 症状

openspec/specs/platform/host-boundary/spec.md — "Fresh homes inherit model credentials within strict boundaries": at profile boot on a fresh home, the pack SHALL one-way copy unresolved credential `refs:` (bare or quoted YAML keys) from `$BSIM_CREDENTIALS_HOME` (default `~/.dsh`) into the current home's managed store ...

A valid four-space-indented `refs:` document: `LocalCredentialProvider` describes it as configured=true (source file, masked key), but `refsSectionNames` returns `[]` and `inheritCredentials` returns `{copied:[],reason:"empty-source"}`; after inheritance the current store is `configured:false`, so the Web client shows "Add API key" onboarding although the key is present. Observed.

## 根因

`refsSectionNames` (`host/credentials.ts` L104) builds candidate names with a fixed two-space indentation regex `^ {2}(?:"…"|'…'|[A-Za-z_][A-Za-z0-9_]*):` (L115). Four-space YAML is legal and DSH's own provider resolves it; the scanner sees none and the empty-source path is silent.

## 复现

`node_modules/.bin/tsx runtime/round3-hunt/host-services/poc-credentials-refs-indent.ts`

## 本该红的检查

`tests/lib/host/host-credentials.spec.ts` "the candidate scan reads only the refs section" feeds only a two-space fixture; no differential against `LocalCredentialProvider` for another legal indentation.

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/host/host-credentials.spec.ts :: a valid four-space refs document yields the candidate names
- 必须保持：Two-space fixtures and the refs-only boundary (no other top-level keys) stay green.

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "a valid four-space refs document yields the candidate names" tests/lib/host/host-credentials.spec.ts` -> deepEqual [] vs ['DEEPSEEK_API_KEY','OPENROUTER_API_KEY','QUOTED_KEY','BLOCK_KEY']
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-901` -> RED then GREEN（反向补丁见下）

````diff
diff --git b/packages/bizsim-pack/src/host/credentials.ts a/packages/bizsim-pack/src/host/credentials.ts
index 33c817a3..6d2be553 100644
--- b/packages/bizsim-pack/src/host/credentials.ts
+++ a/packages/bizsim-pack/src/host/credentials.ts
@@ -98,28 +98,21 @@ function isNonObjectCtor(value: unknown): value is StoreConstructor {
  * Names only, never values: a name this misses is a reference not inherited,
  * and a name it invents resolves to nothing in the provider, so the scan can
  * never corrupt a value. Top-level keys are at column 0 and a `refs:` entry at
- * the indentation of its first entry (two spaces in the usual document, but any
- * legal YAML indentation is accepted); a block-scalar body is indented deeper
- * than its key, so it cannot match the entry pattern.
+ * exactly two spaces; a block-scalar body is indented deeper than its key, so it
+ * cannot match the entry pattern.
  */
 export function refsSectionNames(text: unknown): string[] {
   const names = new Set<string>()
   let inRefs = false
-  let refsIndent: number | null = null
   for (const line of asText(text).split('\n')) {
     if (/^[A-Za-z"']/.test(line)) {
       inRefs = /^["']?refs["']?:\s*(?:#.*)?$/.test(line)
-      refsIndent = null
       continue
     }
     if (!inRefs) continue
-    if (/^\s*(?:#.*)?$/.test(line)) continue
-    const indent = /^ */.exec(line)?.[0].length ?? 0
-    if (refsIndent === null) refsIndent = indent
-    if (indent !== refsIndent) continue
     // A hand-written store may quote the key (escaped quotes included); the host
     // provider resolves both forms, so the candidate name is the unquoted scalar.
-    const match = /^(?:"((?:[^"\\]|\\.)+)"|'((?:[^']|'')+)'|([A-Za-z_][A-Za-z0-9_]*)):/.exec(line.slice(refsIndent))
+    const match = /^ {2}(?:"((?:[^"\\]|\\.)+)"|'((?:[^']|'')+)'|([A-Za-z_][A-Za-z0-9_]*)):/.exec(line)
     if (match) {
       const name = match[1] !== undefined
         ? match[1].replace(/\\(["\\])/g, '$1')
````

## 修复关联

- `packages/bizsim-pack/src/host/credentials.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

