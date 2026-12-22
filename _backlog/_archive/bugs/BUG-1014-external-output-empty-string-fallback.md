---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-gates-protocol-and-cli-truth
family: round6-cli-flags-contract
review: agent
reviewed: 2026-12-22
reviewer: subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
review_note: pnpm backlog:prove-red BUG-1014-external-output-empty-string-fallback: RED->GREEN; approved by subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
---

# BUG-1014: withExternalCaseOutput treats explicit out: "" as omitted and silently writes defaultOut

## 症状

直接向 `withExternalCaseOutput`（`packages/bizsim-pack/src/lib/case-ops.ts`）传入显式空字符串 `out: ''` 时，函数没有拒绝非法空输出路径，而是静默回退到 `defaultOut` 并完成写入。

## 根因

Trigger → mechanism → symptom：
- `withExternalCaseOutput` 使用真值判断 `const target = out ? path.resolve(out) : path.resolve(fallback)`，把 `''` 与 `null`/`undefined` 等同处理。
- 尽管 CLI 层 `parseCommand` 会拦截空 `--out ""`，共享库函数作为 `bsim export` 与 `bsim pack` 的唯一输出 owner 缺少对空字符串/纯空白 `out` 的显式拒绝。

Owner：`packages/bizsim-pack/src/lib/case-ops.ts`（`withExternalCaseOutput`）。

Boundary：
- `out: null` 与 `out: undefined` 仍正常使用 `defaultOut`。
- 合法外部路径与 in-case/symlink 拒绝逻辑保持不变。

## 复现

在隔离临时目录用真实 `initRun` 创建 `case-c18` 后执行（`laneC-repro.ts` C-18）：

```ts
const fallback = path.join(root, 'ws-c18', 'runs', 'case-c18.tar')
const written = withExternalCaseOutput(
  { caseDir: runDir, out: '', defaultOut: fallback, allowOverwrite: true },
  () => 'data',
)
```

观察输出：

```text
C-18 OBSERVED (out=""): {
  written: '/var/folders/.../ws-c18/runs/case-c18.tar',
  expectedError: true
}
```

预期输出：显式传入 `out: ''`（或仅空白字符）时抛出错误，不写入 `defaultOut`。

## 本该红的检查

**缺失检查面：入口/边界输入**。现有测试仅经 CLI 传入 `--out ""`（被 `parseCommand` 提前拦截），未直接测 `withExternalCaseOutput({ out: '' })`。

## 修复编组

- 编组: cluster
- 共同契约: CLI 参数解析与 `--json` / 路径标志合同不得静默忽略、覆盖或篡改调用方显式传入的参数。
- 同组: BUG-1007, BUG-1014, BUG-1015

## 修好判据

- 永久回归: `tests/lib/case/case-export.spec.ts` :: `withExternalCaseOutput rejects explicit empty out instead of falling back`
- boundary：`out: null` 与 `out: undefined` 继续写入 `defaultOut`。

## 红绿证据

fix commit: `b5975d68` (base `01bafe08`, change `round6-gates-protocol-and-cli-truth`)

- 先红: `pnpm exec vitest run tests/lib/case/case-export.spec.ts -t "withExternalCaseOutput rejects explicit empty out instead of falling back"` -> fail before `b5975d68` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/lib/case/case-export.spec.ts -t "withExternalCaseOutput rejects explicit empty out instead of falling back"` -> pass at `b5975d68`
- 变异: `pnpm backlog:prove-red BUG-1014-external-output-empty-string-fallback` (reverse patch embedded below)

```diff
diff --git b/packages/bizsim-pack/src/lib/case-ops.ts a/packages/bizsim-pack/src/lib/case-ops.ts
index d0679b96..01d913c4 100644
--- b/packages/bizsim-pack/src/lib/case-ops.ts
+++ a/packages/bizsim-pack/src/lib/case-ops.ts
@@ -378,7 +378,8 @@ export function renameDirWithRollback<T>(
   }
 }
 
-function openAuditAppend(archiveDir: string, fileName: string): number {
+/** Append one JSONL record to a symlink-refused file opened with O_NOFOLLOW. */
+export function appendAuditRecord(archiveDir: string, fileName: string, row: Record<string, unknown>): void {
   ensurePrivateDir(archiveDir, 0o700)
   const file = path.join(archiveDir, fileName)
   const leaf = lstatOrNull(file)
@@ -390,8 +391,9 @@ function openAuditAppend(archiveDir: string, fileName: string): number {
   }
   const { O_WRONLY, O_APPEND, O_CREAT, O_NOFOLLOW } = fs.constants
   const flags = O_WRONLY | O_APPEND | O_CREAT | O_NOFOLLOW
+  let fd: number
   try {
-    return fs.openSync(file, flags, 0o600)
+    fd = fs.openSync(file, flags, 0o600)
   } catch (error) {
     const code = errorCodeOf(error)
     if (code === 'ELOOP' || code === 'EMLINK') {
@@ -401,17 +403,6 @@ function openAuditAppend(archiveDir: string, fileName: string): number {
     // host path or the errno (BUG-787).
     throw new GrammarError(RULE.ATOMIC, `cannot append ${fileName}: ${fsFailureClauseOf(error)}`)
   }
-}
-
-/** Preflight one JSONL audit sink without appending a row. */
-export function assertAuditWritable(archiveDir: string, fileName: string): void {
-  const fd = openAuditAppend(archiveDir, fileName)
-  fs.closeSync(fd)
-}
-
-/** Append one JSONL record to a symlink-refused file opened with O_NOFOLLOW. */
-export function appendAuditRecord(archiveDir: string, fileName: string, row: Record<string, unknown>): void {
-  const fd = openAuditAppend(archiveDir, fileName)
   try {
     fs.writeSync(fd, `${JSON.stringify(row)}\n`)
   } catch (error) {
@@ -583,11 +574,8 @@ export function withExternalCaseOutput<T>(
   { caseDir, out = null, defaultOut = null, force = false, allowOverwrite = false, label = 'output' }: ExternalOutputOptions,
   produceFn: (target: string, helpers: ExternalOutputHelpers) => T | string | Buffer,
 ): T | string {
-  if (out !== null && (typeof out !== 'string' || out.trim() === '')) {
-    throw new Error(`${label} path must be a non-empty string`)
-  }
   const fallback = defaultOut ?? ''
-  const target = out !== null ? path.resolve(out) : path.resolve(fallback)
+  const target = out ? path.resolve(out) : path.resolve(fallback)
   assertOutputOutsideCase(caseDir, target, { label })
   assertNoOutputParentSymlinks(target, label)
   const existsMessage = `${label} exists: ${target}; pass --force to replace it`
```

## 修复关联

- `packages/bizsim-pack/src/lib/case-ops.ts`（`withExternalCaseOutput`）
- `packages/bizsim-pack/src/lib/case-export.ts`（`exportCase`）
- `packages/bizsim-pack/scripts/bsim/commands/pack.ts`
