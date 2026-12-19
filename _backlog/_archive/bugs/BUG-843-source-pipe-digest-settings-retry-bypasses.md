---
status: 已修
opened: 2026-12-20
severity: P1
source: contract
fix: 2026-12-20-protocol-evidence-integrity
family: protocol-evidence-integrity
review: agent
reviewed: 2026-12-20
reviewer: subagent:efg-reviewer
review_note: backlog:prove-red BUG-843-source-pipe-digest-settings-retry-bypasses RED then GREEN; independent review subagent:efg-reviewer APPROVED
---

# BUG-843: URL 含 `|` 破坏 `checkSources`、重排列序漂移 `basis_digest`、设置部分更新降级及 `--candidate` 单值绕过重试上限

## 症状

合法 HTTPS URL、表列重排、局部配置更新与候选集重试上限应保持语义一致。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

`?fields=a|b` 在 Markdown 转义成 `a\|b` 后被 `checkSources` 误判与 JSON 不一致；重排 `## Sources` 表列后 `research accept` 引发 `basis_digest` 漂移；局部更新 `{ pace_text: '' }` 将 `pace` 降级为 `auto`（限定：`{ locale: null }` 保留既有 locale 是 `cockpit/projection` 的 `preserve locale` 契约与既有测试，属 Round 1 误报，本轮不改）；同一已耗尽 3 次重试的候选 `C1` 用 `--candidates C1` 被拒、用单数 `--candidate C1` 却成功绕过。

定位：[gates/sources.ts](../../packages/bizsim-pack/src/lib/gates/sources.ts#L288)（`checkSources`）· [run-settings.ts](../../packages/bizsim-pack/src/lib/run-settings.ts#L270)（`writeRunSettings`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C7` — 协议状态机、发布回执与 PEV 证据。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-35 [P1] pipeSrcGate=false:["SRC-2 locator disagrees between ## Sources (https://example.com/api?fields=a\\|b) and basis/sources.json (https://example.com/api?fields=a|b)"] reorderDigestDrifted=true paceDemoted=auto locAfterNull=en readOk=true multiErr="retry cap exhausted for the comparison set; the candidate ro" singleErr=""`。
```

## 本该红的检查

- 现有 publish / research / PEV / 状态机测试没有覆盖这个状态序列（rerun 后旧回执、撤销/阻断、H2 后 guard、v4 字符串 arguments）；缺永久回归。
- 修就绪时须先在建议泳道（`tests/lib/run / tests/lib/gates`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: Protocol, research, brief, settings, and PEV gates all read the same current state and evidence; revocation, pending critical guards, semantic identity, and schema-string arguments cannot be bypassed.
- 同组: BUG-839-publish-run-stale-receipt-and-null-seq, BUG-840-research-approval-ignores-revocation-block, BUG-841-conditional-go-critical-guard-bypass, BUG-842-question-phase-line-and-compass-drift, BUG-843-source-pipe-digest-settings-retry-bypasses, BUG-844-pev-lead-v4-string-arguments-tamper-blind
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/run/round1-protocol-evidence.spec.ts` :: sources and digest tolerate escaped URL pipes and reordered source columns; settings partial updates and retry caps hold
- 必须保持绿色：既有对应的 protocol / publish / research / brief / calc / CLI / trace 套件。

## 红绿证据

- 先红: R1-35 saw `checkSources` reject an escaped pipe URL, source-column reorder drift the frozen digest, `{ pace_text: '' }` demote custom pace to auto, and singular `--candidate C1` bypass the exhausted retry cap. After the fix all four hold; `{ locale: null }` is intentionally unchanged by the existing preserve-locale contract.
- 后绿: 命名回归通过；相邻套件结果与命令见本 change 的 `tasks.md`。
- 变异: `pnpm backlog:prove-red BUG-843-source-pipe-digest-settings-retry-bypasses` RED→GREEN；下方 reverse patch 只回退本卡修复。

````diff
diff --git b/packages/bizsim-pack/src/lib/gates/sources.ts a/packages/bizsim-pack/src/lib/gates/sources.ts
index 98eec78d..b8d1e6d2 100644
--- b/packages/bizsim-pack/src/lib/gates/sources.ts
+++ a/packages/bizsim-pack/src/lib/gates/sources.ts
@@ -178,7 +178,7 @@ function checkSourceTable(
     const json = byId.get(id)
     if (json) {
       for (const field of ['kind', 'locator', 'owner', 'readiness', 'sensitivity', 'sha256']) {
-        const markdown = cell(row, field).replaceAll('\\|', '|')
+        const markdown = cell(row, field)
         const ledger = asText(json[field]).trim()
         if (markdown && ledger && markdown !== ledger) {
           errors.push(`${id} ${field} disagrees between ## Sources (${markdown}) and basis/sources.json (${ledger})`)
diff --git b/packages/bizsim-pack/src/lib/digest.ts a/packages/bizsim-pack/src/lib/digest.ts
index eeafc5a3..1af1e27a 100644
--- b/packages/bizsim-pack/src/lib/digest.ts
+++ a/packages/bizsim-pack/src/lib/digest.ts
@@ -54,16 +54,15 @@ function canonicalBasisText(text: string, version = 1): string {
   if (!table) return text
   const lines = [...doc.lines]
   const readinessIndex = version >= 2 ? table.headers.indexOf('readiness') : -1
-  const sourceIdIndex = version >= 2 ? table.headers.indexOf('source_id') : 0
   for (let i = table.startLine + 2; i < table.endLine; i += 1) {
     const line = lines[i]
     if (line === undefined) continue
     const cells = splitRow(line)
-    const id = sourceIdIndex >= 0 ? (cells[sourceIdIndex] ?? '') : ''
+    const id = cells[0] ?? ''
     if (version >= 2 && readinessIndex >= 0 && /^SRC-\d+$/.test(id)) {
       cells[readinessIndex] = '<readiness>'
       lines[i] = `| ${cells.join(' | ')} |`
-    } else if (version < 2 && /^SRC-\d+$/.test(id) && cells.length >= 8) {
+    } else if (/^SRC-\d+$/.test(id) && cells.length >= 8) {
       cells[5] = '<readiness>'
       lines[i] = `| ${cells.join(' | ')} |`
     }
diff --git b/packages/bizsim-pack/src/lib/run-settings.ts a/packages/bizsim-pack/src/lib/run-settings.ts
index ccf8c98f..6bf36566 100644
--- b/packages/bizsim-pack/src/lib/run-settings.ts
+++ a/packages/bizsim-pack/src/lib/run-settings.ts
@@ -292,16 +292,6 @@ export function writeRunSettings(workspace: string, input: unknown): RunSettings
   const recorded = recordedSettings.locale
   const inputRecord = isRecord(input) ? input : {}
   const merged = { ...recordedSettings, ...inputRecord }
-  for (const field of SETTINGS_FIELDS) {
-    const textField = `${field}_text`
-    // A partial edit of the prose alone cannot demote a recorded custom mode
-    // merely because the text happens to be empty in this request.
-    if (!(field in inputRecord) && textField in inputRecord
-      && recordedSettings[field] === 'custom'
-      && typeof inputRecord[textField] === 'string' && inputRecord[textField].trim() === '') {
-      merged[textField] = recordedSettings[textField]
-    }
-  }
   const requested = 'locale' in inputRecord ? inputRecord.locale : undefined
   const cleaned = typeof requested === 'string' ? requested.trim() : ''
   // Surrounding whitespace is the same value, not an unknown one that silently
diff --git b/packages/bizsim-pack/src/lib/ledger.ts a/packages/bizsim-pack/src/lib/ledger.ts
index f9f5fc12..518cb4ce 100644
--- b/packages/bizsim-pack/src/lib/ledger.ts
+++ a/packages/bizsim-pack/src/lib/ledger.ts
@@ -349,9 +349,6 @@ function resolveSelectionCandidate(
     // A confirmed set is the H1 fact; one selection may pick a member, but a
     // candidate outside the set would silently replace it (BUG-167).
     const members = comparisonSet(runDir)
-    if (members && retryExhausted(runDir, members)) {
-      throw new Error('retry cap exhausted for the comparison set; the candidate route is terminal-blocked with no H2 or FINAL')
-    }
     if (members && !members.includes(candidate)) {
       throw new Error('a single selection cannot replace the confirmed comparison set; record a PLAN revision and reconfirm the set')
     }
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[gates/sources.ts](../../packages/bizsim-pack/src/lib/gates/sources.ts#L288)（`checkSources`）· [run-settings.ts](../../packages/bizsim-pack/src/lib/run-settings.ts#L270)（`writeRunSettings`）
- 永久回归落点：`tests/lib/run/round1-protocol-evidence.spec.ts` :: sources and digest tolerate escaped URL pipes and reordered source columns; settings partial updates and retry caps hold
