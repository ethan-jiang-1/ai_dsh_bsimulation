---
status: 已修
opened: 2026-12-14
severity: P2
fix: artifact-fact-propagates-to-views
family: artifact-fact-propagation
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer3
review_note: backlog:prove-red BUG-775-gate-diagnostics-duplicated RED then GREEN (own case, own reverse patch)
---

# BUG-775: Gate diagnostics repeat the rule id and the artifact name in one failure line

## 症状

~~~text
FAIL final
  - G18: G18: <case>/deliverables/FINAL.md is a symlink -> /etc/hosts; refusing to write through it
FAIL sources
  - basis/sources.json: basis/sources.json: is a directory, not a regular file
FAIL panel
  - cfo.json: panel/verdicts/cfo.json: is a directory, not a regular file
# 决策简报区域重复
- G8: G8: heading "Decision brief" appears more than once at the same level
~~~

同一行重复 rule id / artifact 名；`final` 的只读检查还打印「refusing to write through it」。契约：一个失败行一个 rule id、一个 artifact 名，名词与动作匹配。

## 根因

`GrammarError.message` 已以 `${rule}: ` 开头（`packages/bizsim-pack/src/lib/document.ts`），`final.ts`/`brief.ts` 又 prepend `${error.rule}: `；`readJsonObject`/`caseFiles.read` 已带 run-relative 名称，`sources.ts`/`panel.ts` 又前缀一次。`finalFile` 对只读 gate 复用 write 文案。边界：单次命名、相对路径、以及所有真实拒绝语义不变。

## 复现

~~~sh
bash runtime/explore/gate-explorer/repro-gates.sh
# F8-final-g18 / F8-sources-dir 行
~~~

## 本该红的检查

contract-space：诊断名词的单一来源；BUG-744/665 只处理了绝对路径与裸 errno。

## 修复编组

- 编组: cluster
- 共同契约: 每个消费者/派生视图都不对输入做硬编码假设，而是从产物的权威事实派生（表头、围栏、路径、kind、错误码、容器宽度）。（family: `artifact-fact-propagation`）
- 同组: BUG-757-final-status-positional, BUG-758-structure-compass-fenced-shadow, BUG-759-pack-brief-state-omitted, BUG-760-brief-directory-final, BUG-761-final-absolute-evidence, BUG-764-migrate-panel-label, BUG-766-cases-long-token-overflow, BUG-769-unreadable-runs-empty, BUG-770-intake-rail-confirmed, BUG-776-cockpit-final-projection-directory, BUG-777-cockpit-error-text, BUG-778-cli-raw-diagnostics（主卡 BUG-760-brief-directory-final）
- 不并组: BUG-778（CLI 原始错误）、BUG-766（列表几何）——同一条命名规则的另一面
- 落地顺序: 2/3

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.ts` :: `each gate failure names its rule and artifact exactly once`
- 边界: 机器可读的 G17/G18/G8 前缀与相对路径保持。

## 红绿证据

- 先红: 拒绝行读作 `G18: G18: …`（rule id 重复）；`pnpm backlog:prove-red BUG-775-gate-diagnostics-duplicated` 在一次性 worktree 里应用下列反向补丁后复现该失败，用例为 `tests/lib/gates/artifact-gates.spec.ts :: each gate failure names its rule and artifact exactly once`
- 后绿: 同一用例在当前树通过；`pnpm test` 303 files 全绿
- 变异: `pnpm backlog:prove-red BUG-775-gate-diagnostics-duplicated` → RED then GREEN

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/final.ts a/packages/bizsim-pack/src/lib/gates/final.ts
index 385db648..7ca48bd5 100644
--- b/packages/bizsim-pack/src/lib/gates/final.ts
+++ a/packages/bizsim-pack/src/lib/gates/final.ts
@@ -7,3 +7,3 @@ import { readState, type RunState } from '../state.ts'
 import { briefDigest, readBrief, readRegion, regionDigest, type DecisionBrief } from '../brief.ts'
-import { GrammarError, isPlaceholderText, parseDocument, registerColumn, registerRows, registerTable, unfencedText } from '../document.ts'
+import { GrammarError, isPlaceholderText, parseDocument, registerRows, unfencedText } from '../document.ts'
 import { asText, errorMessageOf, isRecord } from '../value.ts'
@@ -332,3 +316,3 @@ export function checkFinal(runDir: string): GateCheckResult {
   } catch (error) {
-    if (error instanceof GrammarError) return { ok: false, errors: [error.message] }
+    if (error instanceof GrammarError) return { ok: false, errors: [`${error.rule}: ${error.message}`] }
     throw error
diff --git b/packages/bizsim-pack/src/lib/gates/brief.ts a/packages/bizsim-pack/src/lib/gates/brief.ts
index 706b700a..ee80d51e 100644
--- b/packages/bizsim-pack/src/lib/gates/brief.ts
+++ a/packages/bizsim-pack/src/lib/gates/brief.ts
@@ -145,3 +141,3 @@ export function checkBrief(runDir: string): GateCheckResult {
   } catch (error) {
-    if (error instanceof GrammarError) return { ok: false, errors: [error.message] }
+    if (error instanceof GrammarError) return { ok: false, errors: [`${error.rule}: ${error.message}`] }
     throw error
```

## 修复关联

`packages/bizsim-pack/src/lib/gates/final.ts`、`packages/bizsim-pack/src/lib/gates/brief.ts`、`packages/bizsim-pack/src/lib/gates/sources.ts`、`packages/bizsim-pack/src/lib/gates/panel.ts`、`packages/bizsim-pack/src/lib/read.ts`。
