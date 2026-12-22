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
review_note: pnpm backlog:prove-red BUG-957-coverage-route-prefixes-pass → RED then GREEN（反向补丁见下）。
---

# BUG-957: Sources gate accepts invented coverage routes and empty revisit date

## 症状

真实 `runGate(runDir,'sources')` 对 `## Coverage` 中一个 `required` + `missing` 的行，接受以下路由文字并返回 `ok:true, errors:[]`：

```text
human_now_later
hard_stopXYZ
research_batch_typo
revisit:
```

产品的路由集合是 `human_now`、`hard_stop`、`research_batch` 或 `revisit:<date>`；不带日期的 `revisit:` 和前三个带后缀的拼写都不是其中一项。对照的合法 `human_now` 与 `revisit: 2027-01-01` 通过，纯 `nonsense` 和非法 requirement `mandatory` 被正确拒绝。

违反 [Basis 行与覆盖表合同：闭合枚举严格校验，required+missing 必须声明 route](../../openspec/specs/artifacts/basis/spec.md#L18-L38) 以及产品随附 Lead 技能列出的四种合法路由 `human_now | hard_stop | research_batch | revisit:<date>`（[basis skill](../../packages/bizsim-pack/presets/lead/skills/basis/SKILL.md#L30-L34)）。gate 自己的错误文本也宣称同一集合；不能把任意以此开头的字符串当作合法可路由状态。

## 根因

`gates/sources.ts` 的 `COVERAGE_ROUTES` 写成无锚定结尾的分支正则 `/^(human_now|hard_stop|research_batch|revisit:)/i`，并用 `.test(route)`；前三分支允许任意尾巴，`revisit:` 后也不检查日期正文。因此 `human_now_later` 等错误枚举被前缀匹配接受，`revisit:` 空日期也不构成显式延期。其它 requirement/state 用数组 `.includes` 精确比较，不是它们有问题。

边界：合法四个路由（含带日期的 revisit）必须继续通过；任意文本应拒绝；闭合枚举其它字段的精确性不能退步。revisit 日期宜是显式合法日期或非空有约定格式，修法不应把任意时区文字混入枚举，也不改合同扩大白名单。路由是桌面 Gate 的明确语义字段，并非普通说明文本。

## 复现

2026-12-22、`0fe378a5`、Node `v24.23.0`。隔离临时 case 通过真实 `initRun`/`writeFrame`/`writeBasis` 建好，再只替换 `## Coverage` 的一行 route 单元格，调用真实 `runGate(dir,'sources')`：

```sh
node --import tsx runtime/tmp/round4-hunt/readers2/probe-coverage-route-enum.ts
```

`runtime/tmp/round4-hunt/readers2/probe-coverage-route-enum.out.txt` 与 `runtime/tmp/round4-hunt/readers2/lead-coverage-route.log` 一致：

```text
valid human_now / valid revisit: 2027-01-01   ok=true
negative nonsense / bad requirement mandatory ok=false (expected errors)
human_now_later, hard_stopXYZ, research_batch_typo, revisit:  all ok=true, errors=[]
```

探针创建并清理临时目录，不改产品/真实 case。只证明了 sources gate 的裁定；不声称这种行已经跨过其它所有 gate 或可以成功推进/publish。

## 本该红的检查

**缺失检查面：断言**。现有单位／source token 回归测了 `nonsense` 的完全错路由，但未测合法词作为前缀后加后缀、或 `revisit:` 无日期；正则 `.test` 无尾锚点被纯错词负控掩盖。回归应对四个闭合值做精确正控及其后缀负控，revisit 空值与带合法日期对照，并保留非法 requirement 失败。

## 修复编组

- 编组: cluster
- 不并组: BUG-958 已复核撤卡（未解决条件与已解决标记不同）；占位值四卡 BUG-951/952/956/962 已由前一 change 修复归档。

## 修好判据

- 永久回归: `tests/lib/gates/sources.spec.ts` :: `coverage route values require an exact closed value and dated revisit`
- boundary：原有正控与负控由同名回归及现有 suites 覆盖，修复不改变已接受输入。

## 红绿证据

- 先红: 按本卡反向补丁回退生产修复后，`tests/lib/gates/sources.spec.ts` :: `coverage route values require an exact closed value and dated revisit` 失败（断言非导入错误）。
- 后绿: 恢复修复后同一测试通过；类型检查与受影响套件通过。
- 变异: `pnpm backlog:prove-red BUG-957-coverage-route-prefixes-pass` → RED then GREEN（反向补丁见下）。

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/sources.ts a/packages/bizsim-pack/src/lib/gates/sources.ts
index 6128ed9f..84516cdf 100644
--- b/packages/bizsim-pack/src/lib/gates/sources.ts
+++ a/packages/bizsim-pack/src/lib/gates/sources.ts
@@ -2,7 +2,7 @@ import path from 'node:path'
 import { gateData } from './gate-data.ts'
 import { caseFiles, readJsonObject } from '../read.ts'
 import { hasSectionContent, sectionTable } from '../md.ts'
-import { parseDocument, registerColumn, registerTable } from '../document.ts'
+import { parseDocument, registerRows } from '../document.ts'
 import type { RunState } from '../state.ts'
 import { asText, isRecord } from '../value.ts'
 import { readVersionedGateState, type GateCheckResult } from './read-state.ts'
@@ -35,7 +35,7 @@ function unescapeMdCell(text: string): string {
 
 const SOURCE_COLUMNS = ['source_id', 'kind', 'locator', 'owner', 'sha256', 'readiness', 'sensitivity'] as const
 const COVERAGE_COLUMNS = ['item', 'requirement', 'state', 'route'] as const
-const COVERAGE_ROUTES = /^(?:human_now|hard_stop|research_batch|revisit:\s*\d{4}-\d{2}-\d{2})$/i
+const COVERAGE_ROUTES = /^(human_now|hard_stop|research_batch|revisit:)/i
 
 function tokens(value: unknown): string[] {
   return asText(value)
@@ -295,13 +295,9 @@ function checkDecisionRefs(runDir: string, ids: ReadonlySet<string>, errors: str
   const files = caseFiles(runDir)
   const file = path.join(runDir, 'assessment/DECISIONS.md')
   if (!files.exists(file)) return
-  const table = registerTable(parseDocument(files.read(file)))
-  if (!table) return
-  const evidenceCol = registerColumn(table.headers, 'evidence_refs')
-  if (evidenceCol < 0) return
-  for (const cells of table.data.filter(row => /^D-\d+$/.test((row[0] ?? '').trim()))) {
-    const id = cells[0]?.trim() ?? ''
-    const evidence = cells[evidenceCol] ?? ''
+  for (const cells of registerRows(parseDocument(files.read(file)), /^D-\d+$/)) {
+    const id = cells[0] ?? ''
+    const evidence = cells[3] ?? ''
     for (const token of sourceTokens(evidence)) {
       if (!ids.has(token)) errors.push(`${id} evidence cites ${token}, which is not in basis/sources.json`)
     }
```

## 修复关联

- `packages/bizsim-pack/src/lib/gates/sources.ts` 的 `COVERAGE_ROUTES` 与 Coverage 行校验、随附 `packages/bizsim-pack/presets/lead/skills/basis/SKILL.md` 路由说明；其它用前缀 `.test` 验证闭集标签的 gate 应 sweep 但不另计。fix change: `2026-12-22-round4-contract-truth-remediation`。
