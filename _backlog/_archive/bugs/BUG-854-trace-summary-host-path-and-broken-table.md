---
status: 已修
opened: 2026-12-20
severity: P1
source: contract
fix: 2026-12-20-cli-deployment-trace-integrity
family: cli-deployment-trace-integrity
review: agent
reviewed: 2026-12-20
reviewer: subagent:efg-reviewer
review_note: backlog:prove-red BUG-854-trace-summary-host-path-and-broken-table RED then GREEN; independent review subagent:efg-reviewer APPROVED
---

# BUG-854: `traceSummaryDocument` 泄漏宿主机 `cwd`、`portableCaseText` 破坏 macOS `/private/tmp` 路径且 `TRACE.md` 输出无分隔行表格

## 症状

导出轨迹摘要不得携带宿主机绝对路径；`$DSH_HOME` 脱敏需前缀锚定；生成的 `TRACE.md` 表格需能被 `parseDocument` 识别。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

`session-summary.json` 保留原始 `cwd`；子串替换把 `/private/tmp/my-dsh-home/...` 错改成 `/private$DSH_HOME/...`；`.slice(-20)` 切掉表头与分隔行，致 `parseDocument` 解析到 0 张表格。

定位：[trace.ts](../../packages/bizsim-pack/src/lib/trace.ts#L713)（`traceSummaryDocument`）· [trace.ts](../../packages/bizsim-pack/src/lib/trace.ts#L357)（`traceRun`）· [paths.ts](../../packages/bizsim-pack/src/lib/paths.ts#L267)（`portableCaseText`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C9` — CLI、Profile YAML、迁移与轨迹诊断。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-46 [P1] rawCwdLeaked=true cwd=".../r146/ws" mangled="/private$DSH_HOME/sessions/g/s1/session.v4.jsonl" traceParsedTables=0`。
```

## 本该红的检查

- 现有 CLI / profile patch / trace / session diagnosis 测试没有覆盖该输入或失败路径；缺一条负控断言。
- 修就绪时须先在建议泳道（`tests/cli / tests/lib/evidence`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: CLI input, profile-patch ownership, deployment isolation, trace projection, session summary, and migration/navigation boundaries fail closed without residue or host-path leakage.
- 同组: BUG-851-cli-value-flag-swallows-help, BUG-852-profile-patch-yaml-destruction-symlink, BUG-853-doctor-home-warning-setup-leftover, BUG-854-trace-summary-host-path-and-broken-table, BUG-855-session-summary-tool-latch-zstd-crash, BUG-856-v8-gates-migrate-adopt-start-boundaries
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/run/round1-cli-deployment-trace.e2e.ts` :: trace summary, portable path prefixes, and rendered TRACE tables stay sound
- 必须保持绿色：既有对应的 calc / CLI / trace / session 套件。

## 红绿证据

- 先红: R1-46 saw `rawCwdLeaked=true`, `mangled="/private$DSH_HOME/..."`, and `traceParsedTables=0`. After the fix frozen summary cwd is relative, boundary-anchored path text is untouched, and the reconstructed tables parse.
- 后绿: 命名回归通过；相邻套件结果与命令见本 change 的 `tasks.md`。
- 变异: `pnpm backlog:prove-red BUG-854-trace-summary-host-path-and-broken-table` RED→GREEN；下方 reverse patch 只回退本卡修复。

````diff
diff --git b/packages/bizsim-pack/src/lib/paths.ts a/packages/bizsim-pack/src/lib/paths.ts
index 0134985e..615e6e0b 100644
--- b/packages/bizsim-pack/src/lib/paths.ts
+++ a/packages/bizsim-pack/src/lib/paths.ts
@@ -266,21 +266,13 @@ function dshHome(): string | null {
  */
 export function portableCaseText(runDir: string, text: unknown): string {
   let out = asText(text)
-  const replaceRoot = (root: string, replacement: string): void => {
-    if (root.length <= 1) return
-    const escaped = root.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
-    out = out.replace(
-      new RegExp(`(^|[^A-Za-z0-9._-])${escaped}(?=$|[^A-Za-z0-9._-])`, 'g'),
-      (_match, lead: string) => `${lead}${replacement}`,
-    )
-  }
-  for (const root of [...new Set([path.resolve(runDir), canonicalPath(runDir)])].sort((left, right) => right.length - left.length)) {
-    replaceRoot(root, '.')
+  for (const root of new Set([path.resolve(runDir), canonicalPath(runDir)])) {
+    if (root.length > 1) out = out.split(root).join('.')
   }
   const home = dshHome()
-  if (home) replaceRoot(home, '$DSH_HOME')
+  if (home) out = out.split(home).join('$DSH_HOME')
   const userHome = os.homedir()
-  if (userHome) replaceRoot(userHome, '~')
+  if (userHome && userHome.length > 1) out = out.split(userHome).join('~')
   return out
 }
 
diff --git b/packages/bizsim-pack/src/lib/trace.ts a/packages/bizsim-pack/src/lib/trace.ts
index ab52d9f0..1a153cd9 100644
--- b/packages/bizsim-pack/src/lib/trace.ts
+++ a/packages/bizsim-pack/src/lib/trace.ts
@@ -264,13 +264,9 @@ function tableRows(files: CaseFilesHandle, file: string, limit = 20): string[] {
     const data = docTableRows(doc)
     const tables = [...doc.documentTables, ...doc.sections.flatMap(section => section.tables)]
     const firstTable = tables[0]
-    if (!firstTable) return []
-    const header = [
-      `| ${firstTable.headers.join(' | ')} |`,
-      `| ${firstTable.headers.map(() => '---').join(' | ')} |`,
-    ]
+    const header = firstTable ? [`| ${firstTable.headers.join(' | ')} |`] : []
     const body = data.map(({ cells }) => `| ${cells.join(' | ')} |`)
-    return [...header, ...body.slice(-limit)]
+    return [...header, ...body].slice(-limit)
   } catch (error) {
     if (error instanceof GrammarError || errorCodeOf(error) === 'ENOENT') return []
     throw error
@@ -701,23 +697,11 @@ export function childSessionsForRun(runDir: string, leadSessionId: unknown): Chi
 
 /** Regenerate and atomically persist `TRACE.md` under the run lock. */
 export function writeTrace(runDir: string): string {
-  return withLock(runDir, () => {
-    writeAtomic(runDir, 'TRACE.md', portableCaseText(runDir, traceRun(runDir)))
-    return path.join(runDir, 'TRACE.md')
-  })
+  return withLock(runDir, () => writeAtomic(runDir, 'TRACE.md', portableCaseText(runDir, traceRun(runDir))))
 }
 
 const SUMMARY_FILE = 'logs/session-summary.json'
 
-function portableSummaryPath(runDir: string, value: string | null | undefined): string | null {
-  if (typeof value !== 'string' || value === '') return value ?? null
-  const workspace = workspaceKeysOf(runDir).workspace
-  const relative = path.relative(workspace, value)
-  if (relative === '') return '.'
-  if (!relative.startsWith('..') && !path.isAbsolute(relative)) return relative.split(path.sep).join('/')
-  return portableCaseText(runDir, value)
-}
-
 /**
  * The frozen trace summary as a commit entry, or null when the run has no
  * reachable session to freeze.
@@ -738,14 +722,10 @@ export function traceSummaryDocument(runDir: string): { file: string; text: stri
         log: portableCaseText(runDir, facts.lookup.log),
         preset: facts.summary.agentPreset,
       },
-      summary: {
-        ...facts.summary,
-        cwd: portableSummaryPath(runDir, facts.summary.cwd),
-        workingDirectory: portableSummaryPath(runDir, facts.summary.workingDirectory),
-      },
+      summary: facts.summary,
       childSessions: facts.childSessions,
     }
-    return { file: SUMMARY_FILE, text: `${portableCaseText(runDir, JSON.stringify(record, null, 2))}\n` }
+    return { file: SUMMARY_FILE, text: `${JSON.stringify(record, null, 2)}\n` }
   } catch (error) {
     if (error instanceof GrammarError) throw error
     return null
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[trace.ts](../../packages/bizsim-pack/src/lib/trace.ts#L713)（`traceSummaryDocument`）· [trace.ts](../../packages/bizsim-pack/src/lib/trace.ts#L357)（`traceRun`）· [paths.ts](../../packages/bizsim-pack/src/lib/paths.ts#L267)（`portableCaseText`）
- 永久回归落点：`tests/lib/run/round1-cli-deployment-trace.e2e.ts` :: trace summary, portable path prefixes, and rendered TRACE tables stay sound
